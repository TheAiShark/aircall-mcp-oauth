#!/usr/bin/env node
/**
 * Aircall MCP Server with OAuth 2.0
 *
 * Works with:
 * - ChatGPT Custom GPTs (Actions)
 * - Claude (MCP connector)
 * - Any OAuth 2.0 compatible client
 *
 * Endpoints:
 * - GET  /oauth/authorize  - Start OAuth flow
 * - POST /oauth/token      - Exchange code for token
 * - GET  /health           - Health check
 * - POST /mcp              - MCP endpoint (requires Bearer token)
 * - GET  /.well-known/openapi.json - OpenAPI spec for ChatGPT
 */
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./constants.js";
import { initializeApiClient, isApiClientInitialized, handleApiError, listCalls, searchCalls, getCall, getMissedCalls, getTranscription, getSummary, getSentiments, getTopics, getActionItems, listUsers, getUserAvailabilities, updateUserStatus, listTeams, listNumbers, listTags, calculateCallStats, calculateUserPerformance, formatDuration, formatTimestamp, getMissedCallReasonLabel, getAvailabilityLabel, getSubstatusLabel } from "./api-client.js";
import { generateAuthorizationCode, validateAuthorizationCode, generateAccessToken, validateAccessToken, extractBearerToken, validateClientCredentials, validateClientId, buildSuccessRedirect, getOAuthConfig } from "./oauth.js";
// ============================================
// ENVIRONMENT SETUP
// ============================================
const AIRCALL_API_ID = process.env.AIRCALL_API_ID;
const AIRCALL_API_TOKEN = process.env.AIRCALL_API_TOKEN;
const OAUTH_CLIENT_SECRET = process.env.OAUTH_CLIENT_SECRET;
const PORT = parseInt(process.env.PORT || "3000");
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
// Validate required environment variables
if (!AIRCALL_API_ID || !AIRCALL_API_TOKEN) {
    console.error("❌ Error: AIRCALL_API_ID and AIRCALL_API_TOKEN are required.");
    console.error("Get credentials from: https://dashboard.aircall.io/company");
    process.exit(1);
}
if (!OAUTH_CLIENT_SECRET) {
    console.error("❌ Error: OAUTH_CLIENT_SECRET is required for OAuth authentication.");
    console.error("Set a secure random string as your client secret.");
    process.exit(1);
}
// Initialize Aircall API client
initializeApiClient(AIRCALL_API_ID, AIRCALL_API_TOKEN);
// ============================================
// EXPRESS APP SETUP
// ============================================
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// CORS for cross-origin requests
app.use((_req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    next();
});
app.options("*", (_req, res) => {
    res.sendStatus(200);
});
// ============================================
// OAUTH ENDPOINTS
// ============================================
/**
 * GET /oauth/authorize
 * Authorization endpoint - starts the OAuth flow
 */
app.get("/oauth/authorize", (req, res) => {
    const { client_id, redirect_uri, response_type, scope, state } = req.query;
    // Validate required params
    if (!client_id || !redirect_uri || !response_type) {
        return res.status(400).json({
            error: "invalid_request",
            error_description: "Missing required parameters: client_id, redirect_uri, response_type"
        });
    }
    // Validate response_type
    if (response_type !== "code") {
        return res.status(400).json({
            error: "unsupported_response_type",
            error_description: "Only 'code' response_type is supported"
        });
    }
    // Validate client_id
    if (!validateClientId(client_id)) {
        return res.status(400).json({
            error: "invalid_client",
            error_description: "Unknown client_id"
        });
    }
    // Generate authorization code
    const code = generateAuthorizationCode(client_id, redirect_uri, scope || "read write");
    // Redirect back with code
    const redirectUrl = buildSuccessRedirect(redirect_uri, code, state);
    console.log(`✅ OAuth: Issued authorization code for client ${client_id}`);
    return res.redirect(redirectUrl);
});
/**
 * POST /oauth/token
 * Token endpoint - exchanges code for access token
 */
app.post("/oauth/token", (req, res) => {
    const { grant_type, code, redirect_uri, client_id, client_secret } = req.body;
    // Validate grant_type
    if (grant_type !== "authorization_code") {
        return res.status(400).json({
            error: "unsupported_grant_type",
            error_description: "Only 'authorization_code' grant_type is supported"
        });
    }
    // Validate client credentials
    if (!validateClientCredentials(client_id, client_secret)) {
        return res.status(401).json({
            error: "invalid_client",
            error_description: "Invalid client credentials"
        });
    }
    // Validate authorization code
    const codeValidation = validateAuthorizationCode(code, client_id, redirect_uri);
    if (!codeValidation.valid) {
        return res.status(400).json(codeValidation.error);
    }
    // Generate access token
    const accessToken = generateAccessToken(codeValidation.scope);
    console.log(`✅ OAuth: Issued access token for client ${client_id}`);
    return res.json({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 7 * 24 * 60 * 60, // 7 days in seconds
        scope: codeValidation.scope
    });
});
// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================
function requireAuth(req, res, next) {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
        return res.status(401).json({
            error: "unauthorized",
            error_description: "Missing or invalid Authorization header. Use 'Bearer <token>'"
        });
    }
    const validation = validateAccessToken(token);
    if (!validation.valid) {
        return res.status(401).json({
            error: "invalid_token",
            error_description: validation.error
        });
    }
    // Token is valid - continue
    next();
}
// ============================================
// MCP SERVER SETUP
// ============================================
const mcpServer = new McpServer({
    name: "aircall-mcp-oauth",
    version: "1.0.0"
});
// Shared schemas
const PaginationSchema = z.object({
    page: z.number().int().min(1).default(1),
    per_page: z.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE)
}).strict();
const TimeRangeSchema = z.object({
    from: z.number().int().optional().describe("Start time (UNIX timestamp)"),
    to: z.number().int().optional().describe("End time (UNIX timestamp)")
}).strict();
// ============================================
// MCP TOOLS REGISTRATION
// ============================================
// Tool: Get Missed Calls (Priority #1)
mcpServer.registerTool("aircall_get_missed_calls", {
    title: "Get Missed Calls",
    description: "Get all missed/unanswered calls needing follow-up. Shows which agent missed the call, their availability status, and the reason.",
    inputSchema: z.object({
        ...TimeRangeSchema.shape,
        include_stats: z.boolean().default(true).describe("Include statistics breakdown")
    }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const missedCalls = await getMissedCalls({ from: params.from, to: params.to, per_page: 50 });
        const availabilities = await getUserAvailabilities({ per_page: 50 });
        const availabilityMap = new Map(availabilities.users.map(u => [u.id, u.availability]));
        const lines = [`# ❌ Missed Calls Report`, `Total: ${missedCalls.length} missed calls`, ""];
        if (params.include_stats && missedCalls.length > 0) {
            const reasonBreakdown = {};
            const agentMissed = {};
            for (const call of missedCalls) {
                const reason = call.missed_call_reason || "unknown";
                reasonBreakdown[reason] = (reasonBreakdown[reason] || 0) + 1;
                if (call.user)
                    agentMissed[call.user.name] = (agentMissed[call.user.name] || 0) + 1;
            }
            lines.push(`## Statistics`, `### By Reason:`);
            for (const [reason, count] of Object.entries(reasonBreakdown).sort((a, b) => b[1] - a[1])) {
                lines.push(`- ${getMissedCallReasonLabel(reason)}: ${count}`);
            }
            lines.push("");
            if (Object.keys(agentMissed).length > 0) {
                lines.push(`### By Agent:`);
                for (const [agent, count] of Object.entries(agentMissed).sort((a, b) => b[1] - a[1])) {
                    lines.push(`- ${agent}: ${count} missed`);
                }
                lines.push("");
            }
        }
        lines.push(`## Missed Call Details`);
        for (const call of missedCalls) {
            const needsFollowUp = !call.archived ? "⚠️ NEEDS FOLLOW-UP" : "✓ Archived";
            lines.push(`### Call #${call.id} - ${needsFollowUp}`);
            lines.push(`- **Phone**: ${call.raw_digits}`);
            lines.push(`- **Time**: ${formatTimestamp(call.started_at)}`);
            lines.push(`- **Reason**: ${getMissedCallReasonLabel(call.missed_call_reason || "unknown")}`);
            lines.push(`- **Wait Time**: ${formatDuration(call.duration)}`);
            if (call.user) {
                const currentAvailability = availabilityMap.get(call.user.id);
                lines.push(`- **Agent**: ${call.user.name}`);
                lines.push(`- **Agent Status (now)**: ${getAvailabilityLabel(currentAvailability || "unknown")}`);
            }
            else {
                lines.push(`- **Agent**: None assigned (no available agent)`);
            }
            lines.push("");
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get User Performance
mcpServer.registerTool("aircall_get_user_performance", {
    title: "Get User Performance Metrics",
    description: "Get per-agent performance stats: total calls, inbound/outbound, answered/missed, average duration, current status.",
    inputSchema: z.object({
        ...TimeRangeSchema.shape
    }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const [usersResponse, availResponse] = await Promise.all([
            listUsers({ per_page: 50 }),
            getUserAvailabilities({ per_page: 50 })
        ]);
        const allCalls = [];
        let page = 1;
        let hasMore = true;
        while (hasMore && page <= 20) {
            const response = await listCalls({ from: params.from, to: params.to, order: "desc", page, per_page: 50 });
            allCalls.push(...response.calls);
            hasMore = response.meta.next_page_link !== null;
            page++;
        }
        const performance = calculateUserPerformance(allCalls, usersResponse.users, availResponse.users);
        performance.sort((a, b) => b.total_calls - a.total_calls);
        const lines = [`# 👥 User Performance Report`, ""];
        if (params.from || params.to) {
            const fromStr = params.from ? formatTimestamp(params.from) : "Beginning";
            const toStr = params.to ? formatTimestamp(params.to) : "Now";
            lines.push(`**Period**: ${fromStr} → ${toStr}`, "");
        }
        for (const user of performance) {
            const statusIcon = user.availability_status === "available" ? "🟢" : user.availability_status === "in_call" ? "📞" : "🔴";
            const answerRate = (user.answered_calls + user.missed_calls) > 0
                ? Math.round((user.answered_calls / (user.answered_calls + user.missed_calls)) * 100) : 100;
            lines.push(`## ${statusIcon} ${user.user_name}`, `*${user.user_email}*`, "");
            lines.push(`| Metric | Value |`, `|--------|-------|`);
            lines.push(`| Total Calls | ${user.total_calls} |`);
            lines.push(`| Inbound | ${user.inbound_calls} |`);
            lines.push(`| Outbound | ${user.outbound_calls} |`);
            lines.push(`| Answered | ${user.answered_calls} |`);
            lines.push(`| Missed | ${user.missed_calls} |`);
            lines.push(`| Answer Rate | ${answerRate}% |`);
            lines.push(`| Avg Duration | ${formatDuration(user.average_duration_seconds)} |`);
            lines.push(`| Status | ${getAvailabilityLabel(user.availability_status)} |`);
            lines.push("");
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Call Stats
mcpServer.registerTool("aircall_get_call_stats", {
    title: "Get Call Statistics",
    description: "Get aggregated call statistics: total/inbound/outbound counts, answer rate, average duration, missed call breakdown.",
    inputSchema: z.object({ ...TimeRangeSchema.shape }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const allCalls = [];
        let page = 1;
        let hasMore = true;
        while (hasMore && page <= 20) {
            const response = await listCalls({ from: params.from, to: params.to, order: "desc", page, per_page: 50 });
            allCalls.push(...response.calls);
            hasMore = response.meta.next_page_link !== null;
            page++;
        }
        const stats = calculateCallStats(allCalls);
        const lines = [`# 📊 Call Statistics`, ""];
        if (params.from || params.to) {
            lines.push(`**Period**: ${params.from ? formatTimestamp(params.from) : "Beginning"} → ${params.to ? formatTimestamp(params.to) : "Now"}`, "");
        }
        lines.push(`## Volume`);
        lines.push(`- **Total Calls**: ${stats.total_calls}`);
        lines.push(`- **Inbound**: ${stats.inbound_calls} (${stats.total_calls ? Math.round(stats.inbound_calls / stats.total_calls * 100) : 0}%)`);
        lines.push(`- **Outbound**: ${stats.outbound_calls} (${stats.total_calls ? Math.round(stats.outbound_calls / stats.total_calls * 100) : 0}%)`, "");
        const answerRate = (stats.answered_calls + stats.missed_calls) > 0
            ? Math.round((stats.answered_calls / (stats.answered_calls + stats.missed_calls)) * 100) : 0;
        lines.push(`## Performance`);
        lines.push(`- **Answered**: ${stats.answered_calls} ✅`);
        lines.push(`- **Missed**: ${stats.missed_calls} ❌`);
        lines.push(`- **Answer Rate**: ${answerRate}%`, "");
        lines.push(`## Duration`);
        lines.push(`- **Average Duration**: ${formatDuration(stats.average_duration_seconds)}`);
        lines.push(`- **Average Talk Time**: ${formatDuration(stats.average_talk_time_seconds)}`);
        lines.push(`- **Total Time**: ${formatDuration(stats.total_duration_seconds)}`, "");
        if (Object.keys(stats.missed_call_breakdown).length > 0) {
            lines.push(`## Missed Call Breakdown`);
            for (const [reason, count] of Object.entries(stats.missed_call_breakdown).sort((a, b) => b[1] - a[1])) {
                lines.push(`- ${getMissedCallReasonLabel(reason)}: ${count} (${Math.round((count / stats.missed_calls) * 100)}%)`);
            }
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Availabilities
mcpServer.registerTool("aircall_get_availabilities", {
    title: "Get All User Availabilities",
    description: "Get real-time availability status for all users (available, in_call, do_not_disturb, offline, etc.)",
    inputSchema: z.object({ ...PaginationSchema.shape }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const [usersResponse, availResponse] = await Promise.all([
            listUsers({ page: params.page, per_page: params.per_page }),
            getUserAvailabilities({ page: params.page, per_page: params.per_page })
        ]);
        const availMap = new Map(availResponse.users.map(u => [u.id, u.availability]));
        const combined = usersResponse.users.map(user => ({
            id: user.id, name: user.name, email: user.email,
            availability: availMap.get(user.id) || "unknown",
            substatus: user.substatus
        }));
        const byStatus = {};
        for (const user of combined) {
            const status = user.availability;
            if (!byStatus[status])
                byStatus[status] = [];
            byStatus[status].push(user);
        }
        const statusOrder = ["available", "in_call", "after_call_work", "do_not_disturb", "offline"];
        const lines = [`# User Availability Dashboard`, `Total: ${combined.length} users`, ""];
        for (const status of statusOrder) {
            const users = byStatus[status];
            if (!users || users.length === 0)
                continue;
            const icon = status === "available" ? "🟢" : status === "in_call" ? "📞" : status === "after_call_work" ? "⏳" : status === "do_not_disturb" ? "🔕" : "⚫";
            lines.push(`## ${icon} ${getAvailabilityLabel(status)} (${users.length})`);
            for (const user of users) {
                let extra = user.substatus && user.substatus !== "always_opened" && user.substatus !== "always_closed" ? ` - ${getSubstatusLabel(user.substatus)}` : "";
                lines.push(`- ${user.name}${extra}`);
            }
            lines.push("");
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Transcription
mcpServer.registerTool("aircall_get_transcription", {
    title: "Get Call Transcription",
    description: "Get the AI-generated transcription of a call with speaker labels.",
    inputSchema: z.object({ call_id: z.number().int().describe("Call ID") }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const transcription = await getTranscription(params.call_id);
        const lines = [`# Call #${params.call_id} Transcription`, ""];
        if (!transcription.utterances || transcription.utterances.length === 0) {
            lines.push("*No transcription available for this call.*");
        }
        else {
            for (const u of transcription.utterances) {
                const speaker = u.participant_type === "user" ? `🎧 Agent${u.participant_name ? ` (${u.participant_name})` : ""}` :
                    u.participant_type === "voice_virtual_agent" ? "🤖 AI Agent" : `📞 Customer${u.participant_name ? ` (${u.participant_name})` : ""}`;
                lines.push(`**${speaker}** [${formatDuration(Math.round(u.start_time))}]`, `> ${u.text}`, "");
            }
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Summary
mcpServer.registerTool("aircall_get_summary", {
    title: "Get Call Summary",
    description: "Get the AI-generated summary of a call.",
    inputSchema: z.object({ call_id: z.number().int().describe("Call ID") }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const summary = await getSummary(params.call_id);
        return { content: [{ type: "text", text: `# Call #${params.call_id} Summary\n\n${summary.summary || "*No summary available.*"}` }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Sentiments
mcpServer.registerTool("aircall_get_sentiments", {
    title: "Get Call Sentiments",
    description: "Get sentiment analysis for a call (positive/negative/neutral).",
    inputSchema: z.object({ call_id: z.number().int().describe("Call ID") }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const sentiments = await getSentiments(params.call_id);
        const emoji = (s) => s === "positive" ? "😊 Positive" : s === "negative" ? "😞 Negative" : "😐 Neutral";
        const lines = [`# Call #${params.call_id} Sentiment`, "", `**Overall**: ${emoji(sentiments.overall_sentiment)}`];
        if (sentiments.agent_sentiment)
            lines.push(`**Agent**: ${emoji(sentiments.agent_sentiment)}`);
        if (sentiments.customer_sentiment)
            lines.push(`**Customer**: ${emoji(sentiments.customer_sentiment)}`);
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Topics
mcpServer.registerTool("aircall_get_topics", {
    title: "Get Call Topics",
    description: "Get key topics discussed in a call.",
    inputSchema: z.object({ call_id: z.number().int().describe("Call ID") }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const topics = await getTopics(params.call_id);
        const lines = [`# Call #${params.call_id} Topics`, ""];
        if (!topics.topics?.length)
            lines.push("*No topics identified.*");
        else
            topics.topics.forEach(t => lines.push(`- ${t}`));
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Action Items
mcpServer.registerTool("aircall_get_action_items", {
    title: "Get Call Action Items",
    description: "Get action items/tasks identified from a call.",
    inputSchema: z.object({ call_id: z.number().int().describe("Call ID") }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const items = await getActionItems(params.call_id);
        const lines = [`# Call #${params.call_id} Action Items`, ""];
        if (!items.action_items?.length)
            lines.push("*No action items identified.*");
        else
            items.action_items.forEach(i => lines.push(`- [ ] ${i.description}${i.assignee ? ` (${i.assignee})` : ""}`));
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: List Calls
mcpServer.registerTool("aircall_list_calls", {
    title: "List Calls",
    description: "List recent calls with optional time filters.",
    inputSchema: z.object({
        ...TimeRangeSchema.shape,
        order: z.enum(["asc", "desc"]).default("desc"),
        ...PaginationSchema.shape
    }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const response = await listCalls({ from: params.from, to: params.to, order: params.order, page: params.page, per_page: params.per_page, fetch_contact: true });
        const { calls, meta } = response;
        const lines = [`# Aircall Calls`, `Showing ${meta.count} of ${meta.total} (Page ${meta.current_page})`, ""];
        for (const call of calls) {
            const dir = call.direction === "inbound" ? "📥" : "📤";
            const status = call.missed_call_reason ? `❌ ${getMissedCallReasonLabel(call.missed_call_reason)}` : call.answered_at ? "✅" : "⏳";
            lines.push(`${dir} **#${call.id}** ${status} | ${call.raw_digits} | ${formatDuration(call.duration)} | ${call.user?.name || "No agent"}`);
        }
        if (meta.next_page_link)
            lines.push("", `*More results: page=${meta.current_page + 1}*`);
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Search Calls
mcpServer.registerTool("aircall_search_calls", {
    title: "Search Calls",
    description: "Search calls by phone number, user, direction, or tags.",
    inputSchema: z.object({
        phone_number: z.string().optional(),
        user_id: z.number().int().optional(),
        direction: z.enum(["inbound", "outbound"]).optional(),
        tag_ids: z.array(z.number().int()).optional(),
        ...TimeRangeSchema.shape,
        ...PaginationSchema.shape
    }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const response = await searchCalls({
            phone_number: params.phone_number, user_id: params.user_id, direction: params.direction,
            tags: params.tag_ids, from: params.from, to: params.to, page: params.page, per_page: params.per_page, fetch_contact: true
        });
        const lines = [`# Search Results`, `Found ${response.meta.total} calls`, ""];
        for (const call of response.calls) {
            const dir = call.direction === "inbound" ? "📥" : "📤";
            lines.push(`${dir} **#${call.id}** | ${call.raw_digits} | ${formatDuration(call.duration)} | ${formatTimestamp(call.started_at)}`);
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Get Call
mcpServer.registerTool("aircall_get_call", {
    title: "Get Call Details",
    description: "Get detailed information about a specific call.",
    inputSchema: z.object({ call_id: z.number().int() }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const { call } = await getCall(params.call_id, true);
        const lines = [
            `# Call #${call.id}`, "",
            `- **Direction**: ${call.direction === "inbound" ? "📥 Inbound" : "📤 Outbound"}`,
            `- **Phone**: ${call.raw_digits}`,
            `- **Duration**: ${formatDuration(call.duration)}`,
            `- **Started**: ${formatTimestamp(call.started_at)}`,
            call.answered_at ? `- **Talk Time**: ${formatDuration(call.ended_at - call.answered_at)}` : `- **Missed**: ${getMissedCallReasonLabel(call.missed_call_reason || "unknown")}`,
            call.user ? `- **Agent**: ${call.user.name}` : "",
            call.recording ? `- **Recording**: Available` : "",
            call.tags?.length ? `- **Tags**: ${call.tags.map(t => t.name).join(", ")}` : ""
        ].filter(Boolean);
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: List Users
mcpServer.registerTool("aircall_list_users", {
    title: "List Users",
    description: "List all users/agents with their availability status.",
    inputSchema: z.object({ ...PaginationSchema.shape }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const { users, meta } = await listUsers({ page: params.page, per_page: params.per_page });
        const lines = [`# Users (${meta.total})`, ""];
        for (const u of users) {
            const icon = u.available ? "🟢" : "🔴";
            lines.push(`${icon} **${u.name}** (ID: ${u.id})`, `   ${u.email} | ${getAvailabilityLabel(u.availability_status)}`);
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: Update User Status
mcpServer.registerTool("aircall_update_user_status", {
    title: "Update User Status",
    description: "Change a user's availability status.",
    inputSchema: z.object({
        user_id: z.number().int(),
        status: z.enum(["available", "custom", "unavailable"]),
        substatus: z.enum(["out_for_lunch", "on_a_break", "in_training", "doing_back_office", "other"]).optional()
    }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const { user } = await updateUserStatus(params.user_id, params.status, params.substatus);
        return { content: [{ type: "text", text: `✅ Updated ${user.name} to: ${getAvailabilityLabel(user.availability_status)}` }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: List Teams
mcpServer.registerTool("aircall_list_teams", {
    title: "List Teams",
    description: "List all teams.",
    inputSchema: z.object({ ...PaginationSchema.shape }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const { teams, meta } = await listTeams({ page: params.page, per_page: params.per_page });
        const lines = [`# Teams (${meta.total})`, ""];
        for (const t of teams) {
            lines.push(`## ${t.name} (ID: ${t.id})`);
            if (t.users?.length)
                lines.push(`Members: ${t.users.map(u => u.name).join(", ")}`);
            lines.push("");
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: List Numbers
mcpServer.registerTool("aircall_list_numbers", {
    title: "List Numbers",
    description: "List all phone numbers/lines.",
    inputSchema: z.object({ ...PaginationSchema.shape }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const { numbers, meta } = await listNumbers({ page: params.page, per_page: params.per_page });
        const lines = [`# Numbers (${meta.total})`, ""];
        for (const n of numbers) {
            const status = n.open ? "🟢 Open" : "🔴 Closed";
            lines.push(`**${n.name}** | ${n.digits} | ${status} | ID: ${n.id}`);
        }
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// Tool: List Tags
mcpServer.registerTool("aircall_list_tags", {
    title: "List Tags",
    description: "List all call tags.",
    inputSchema: z.object({ ...PaginationSchema.shape }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
}, async (params) => {
    try {
        const { tags, meta } = await listTags({ page: params.page, per_page: params.per_page });
        const lines = [`# Tags (${meta.total})`, "", "Use these IDs when searching calls:", ""];
        tags.forEach(t => lines.push(`- **${t.name}** (ID: ${t.id})`));
        return { content: [{ type: "text", text: lines.join("\n") }] };
    }
    catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
    }
});
// ============================================
// HTTP ENDPOINTS
// ============================================
// Health check
app.get("/health", (_req, res) => {
    res.json({
        status: "ok",
        server: "aircall-mcp-oauth",
        version: "1.0.0",
        aircall_connected: isApiClientInitialized()
    });
});
// OAuth discovery
app.get("/.well-known/oauth-authorization-server", (_req, res) => {
    res.json(getOAuthConfig());
});
// MCP endpoint (protected)
app.post("/mcp", requireAuth, async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true
    });
    res.on("close", () => transport.close());
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
});
// OpenAPI spec for ChatGPT
app.get("/.well-known/openapi.json", (_req, res) => {
    const config = getOAuthConfig();
    res.json({
        openapi: "3.1.0",
        info: {
            title: "Aircall MCP API",
            description: "Access Aircall call data, transcriptions, user availability, and analytics.",
            version: "1.0.0"
        },
        servers: [{ url: BASE_URL }],
        components: {
            securitySchemes: {
                oauth2: {
                    type: "oauth2",
                    flows: {
                        authorizationCode: {
                            authorizationUrl: config.authorization_endpoint,
                            tokenUrl: config.token_endpoint,
                            scopes: { "read": "Read access", "write": "Write access" }
                        }
                    }
                }
            }
        },
        security: [{ oauth2: ["read", "write"] }],
        paths: {
            "/mcp": {
                post: {
                    operationId: "mcpRequest",
                    summary: "MCP Request",
                    description: "Send MCP protocol requests to interact with Aircall",
                    requestBody: { content: { "application/json": { schema: { type: "object" } } } },
                    responses: { "200": { description: "MCP Response" } }
                }
            }
        }
    });
});
// Home page with setup instructions
app.get("/", (_req, res) => {
    res.send(`
<!DOCTYPE html>
<html>
<head><title>Aircall MCP Server</title><style>body{font-family:system-ui;max-width:800px;margin:50px auto;padding:20px;}</style></head>
<body>
  <h1>🎧 Aircall MCP Server</h1>
  <p>This server provides AI access to your Aircall data via OAuth 2.0.</p>
  
  <h2>Endpoints</h2>
  <ul>
    <li><code>GET /health</code> - Health check</li>
    <li><code>GET /oauth/authorize</code> - Start OAuth flow</li>
    <li><code>POST /oauth/token</code> - Get access token</li>
    <li><code>POST /mcp</code> - MCP endpoint (requires Bearer token)</li>
    <li><code>GET /.well-known/openapi.json</code> - OpenAPI spec</li>
  </ul>

  <h2>OAuth Configuration</h2>
  <ul>
    <li><strong>Client ID:</strong> aircall-mcp</li>
    <li><strong>Authorization URL:</strong> ${BASE_URL}/oauth/authorize</li>
    <li><strong>Token URL:</strong> ${BASE_URL}/oauth/token</li>
  </ul>

  <h2>Available Tools</h2>
  <p>17 tools for calls, transcriptions, user status, and analytics.</p>
</body>
</html>
  `);
});
// ============================================
// START SERVER
// ============================================
app.listen(PORT, () => {
    console.log("");
    console.log("🎧 ════════════════════════════════════════════════");
    console.log("   AIRCALL MCP SERVER WITH OAUTH 2.0");
    console.log("════════════════════════════════════════════════════");
    console.log("");
    console.log(`🌐 Server:        ${BASE_URL}`);
    console.log(`🔐 OAuth Auth:    ${BASE_URL}/oauth/authorize`);
    console.log(`🎫 OAuth Token:   ${BASE_URL}/oauth/token`);
    console.log(`📡 MCP Endpoint:  ${BASE_URL}/mcp`);
    console.log(`❤️  Health Check:  ${BASE_URL}/health`);
    console.log("");
    console.log("📋 For ChatGPT:   ${BASE_URL}/.well-known/openapi.json");
    console.log("");
    console.log("🔑 OAuth Client ID: aircall-mcp");
    console.log("🔑 OAuth Secret:    [set via OAUTH_CLIENT_SECRET]");
    console.log("");
    console.log("════════════════════════════════════════════════════");
});
//# sourceMappingURL=index.js.map