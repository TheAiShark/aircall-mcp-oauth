/**
 * Aircall API Client
 * Handles all HTTP communication with Aircall's REST API
 */
import axios, { AxiosError } from "axios";
import { API_BASE_URL, REQUEST_TIMEOUT, MISSED_CALL_REASONS, AVAILABILITY_STATUSES, USER_SUBSTATUSES } from "./constants.js";
// API Client singleton
let apiClient = null;
/**
 * Initialize the API client with Basic Auth credentials
 */
export function initializeApiClient(apiId, apiToken) {
    const credentials = Buffer.from(`${apiId}:${apiToken}`).toString("base64");
    apiClient = axios.create({
        baseURL: API_BASE_URL,
        timeout: REQUEST_TIMEOUT,
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": `Basic ${credentials}`
        }
    });
}
/**
 * Check if API client is initialized
 */
export function isApiClientInitialized() {
    return apiClient !== null;
}
/**
 * Get the initialized API client
 */
function getClient() {
    if (!apiClient) {
        throw new Error("Aircall API client not initialized. Please set AIRCALL_API_ID and AIRCALL_API_TOKEN environment variables.");
    }
    return apiClient;
}
/**
 * Handle API errors with actionable messages
 */
export function handleApiError(error) {
    if (error instanceof AxiosError) {
        if (error.response) {
            const status = error.response.status;
            const data = error.response.data;
            switch (status) {
                case 400:
                    return `Error: Bad request. ${data?.troubleshoot || "Check your parameters."}`;
                case 403:
                    return "Error: Authentication failed. Check your AIRCALL_API_ID and AIRCALL_API_TOKEN.";
                case 404:
                    return "Error: Resource not found. The ID may be incorrect or the resource was deleted.";
                case 405:
                    return `Error: Method not allowed. ${data?.troubleshoot || "This action cannot be performed."}`;
                case 429:
                    return "Error: Rate limit exceeded (60 requests/minute). Please wait before retrying.";
                case 500:
                    return "Error: Aircall server error. Please try again later.";
                default:
                    return `Error: API request failed (${status}). ${data?.troubleshoot || ""}`;
            }
        }
        else if (error.code === "ECONNABORTED") {
            return "Error: Request timed out. Please try again.";
        }
        else if (error.code === "ENOTFOUND") {
            return "Error: Cannot reach Aircall API. Check your internet connection.";
        }
    }
    return `Error: ${error instanceof Error ? error.message : String(error)}`;
}
// ============================================
// CALL ENDPOINTS
// ============================================
export async function listCalls(params) {
    const client = getClient();
    const response = await client.get("/calls", {
        params: { ...params, fetch_contact: params.fetch_contact ?? true }
    });
    return response.data;
}
export async function searchCalls(params) {
    const client = getClient();
    const response = await client.get("/calls/search", {
        params: { ...params, fetch_contact: params.fetch_contact ?? true }
    });
    return response.data;
}
export async function getCall(callId, fetchContact = true) {
    const client = getClient();
    const response = await client.get(`/calls/${callId}`, {
        params: { fetch_contact: fetchContact }
    });
    return response.data;
}
export async function getMissedCalls(params) {
    const allCalls = [];
    let page = params.page || 1;
    let hasMore = true;
    while (hasMore && page <= 10) {
        const response = await listCalls({
            from: params.from,
            to: params.to,
            order: "desc",
            page,
            per_page: params.per_page || 50,
            fetch_contact: true
        });
        const missedCalls = response.calls.filter(call => call.missed_call_reason !== null && call.missed_call_reason !== undefined);
        allCalls.push(...missedCalls);
        hasMore = response.meta.next_page_link !== null;
        page++;
    }
    return allCalls;
}
// ============================================
// AI / CONVERSATION INTELLIGENCE ENDPOINTS
// ============================================
export async function getTranscription(callId) {
    const client = getClient();
    const response = await client.get(`/calls/${callId}/transcription`);
    return response.data;
}
export async function getSummary(callId) {
    const client = getClient();
    const response = await client.get(`/calls/${callId}/summary`);
    return response.data;
}
export async function getSentiments(callId) {
    const client = getClient();
    const response = await client.get(`/calls/${callId}/sentiments`);
    return response.data;
}
export async function getTopics(callId) {
    const client = getClient();
    const response = await client.get(`/calls/${callId}/topics`);
    return response.data;
}
export async function getActionItems(callId) {
    const client = getClient();
    const response = await client.get(`/calls/${callId}/action_items`);
    return response.data;
}
// ============================================
// USER ENDPOINTS
// ============================================
export async function listUsers(params) {
    const client = getClient();
    const response = await client.get("/users", { params });
    return response.data;
}
export async function getUser(userId) {
    const client = getClient();
    const response = await client.get(`/users/${userId}`);
    return response.data;
}
export async function getUserAvailabilities(params) {
    const client = getClient();
    const response = await client.get("/users/availabilities", { params });
    return response.data;
}
export async function getUserAvailability(userId) {
    const client = getClient();
    const response = await client.get(`/users/${userId}/availability`);
    return response.data;
}
export async function updateUserStatus(userId, status, substatus) {
    const client = getClient();
    const body = { availability_status: status };
    if (substatus)
        body.substatus = substatus;
    const response = await client.put(`/users/${userId}`, body);
    return response.data;
}
// ============================================
// TEAM ENDPOINTS
// ============================================
export async function listTeams(params) {
    const client = getClient();
    const response = await client.get("/teams", { params });
    return response.data;
}
export async function getTeam(teamId) {
    const client = getClient();
    const response = await client.get(`/teams/${teamId}`);
    return response.data;
}
// ============================================
// NUMBER ENDPOINTS
// ============================================
export async function listNumbers(params) {
    const client = getClient();
    const response = await client.get("/numbers", { params });
    return response.data;
}
export async function getNumber(numberId) {
    const client = getClient();
    const response = await client.get(`/numbers/${numberId}`);
    return response.data;
}
// ============================================
// CONTACT ENDPOINTS
// ============================================
export async function listContacts(params) {
    const client = getClient();
    const response = await client.get("/contacts", { params });
    return response.data;
}
export async function searchContacts(params) {
    const client = getClient();
    const response = await client.get("/contacts/search", { params });
    return response.data;
}
// ============================================
// TAG ENDPOINTS
// ============================================
export async function listTags(params) {
    const client = getClient();
    const response = await client.get("/tags", { params });
    return response.data;
}
// ============================================
// COMPUTED ANALYTICS
// ============================================
export function calculateCallStats(calls) {
    const stats = {
        total_calls: calls.length,
        inbound_calls: 0,
        outbound_calls: 0,
        answered_calls: 0,
        missed_calls: 0,
        average_duration_seconds: 0,
        average_talk_time_seconds: 0,
        total_duration_seconds: 0,
        missed_call_breakdown: {}
    };
    let totalTalkTime = 0;
    let answeredCount = 0;
    for (const call of calls) {
        if (call.direction === "inbound")
            stats.inbound_calls++;
        else
            stats.outbound_calls++;
        if (call.missed_call_reason) {
            stats.missed_calls++;
            const reason = call.missed_call_reason;
            stats.missed_call_breakdown[reason] = (stats.missed_call_breakdown[reason] || 0) + 1;
        }
        else if (call.answered_at !== null) {
            stats.answered_calls++;
            const talkTime = call.ended_at - call.answered_at;
            totalTalkTime += talkTime;
            answeredCount++;
        }
        stats.total_duration_seconds += call.duration;
    }
    if (calls.length > 0) {
        stats.average_duration_seconds = Math.round(stats.total_duration_seconds / calls.length);
    }
    if (answeredCount > 0) {
        stats.average_talk_time_seconds = Math.round(totalTalkTime / answeredCount);
    }
    return stats;
}
export function calculateUserPerformance(calls, users, availabilities) {
    const userMap = new Map();
    for (const user of users) {
        const availability = availabilities.find(a => a.id === user.id);
        userMap.set(user.id, {
            user_id: user.id,
            user_name: user.name,
            user_email: user.email,
            total_calls: 0,
            inbound_calls: 0,
            outbound_calls: 0,
            answered_calls: 0,
            missed_calls: 0,
            average_duration_seconds: 0,
            availability_status: availability?.availability || user.availability_status,
            substatus: user.substatus
        });
    }
    const userDurations = new Map();
    for (const call of calls) {
        const userId = call.user?.id;
        if (!userId)
            continue;
        const perf = userMap.get(userId);
        if (!perf)
            continue;
        perf.total_calls++;
        if (call.direction === "inbound")
            perf.inbound_calls++;
        else
            perf.outbound_calls++;
        if (call.missed_call_reason)
            perf.missed_calls++;
        else if (call.answered_at !== null)
            perf.answered_calls++;
        if (!userDurations.has(userId))
            userDurations.set(userId, []);
        userDurations.get(userId).push(call.duration);
    }
    for (const [userId, durations] of userDurations) {
        const perf = userMap.get(userId);
        if (perf && durations.length > 0) {
            perf.average_duration_seconds = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
        }
    }
    return Array.from(userMap.values());
}
// ============================================
// FORMATTING HELPERS
// ============================================
export function formatDuration(seconds) {
    if (seconds < 60)
        return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes < 60)
        return `${minutes}m ${remainingSeconds}s`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m ${remainingSeconds}s`;
}
export function formatTimestamp(unixTimestamp) {
    return new Date(unixTimestamp * 1000).toISOString().replace("T", " ").split(".")[0] + " UTC";
}
export function getMissedCallReasonLabel(reason) {
    return MISSED_CALL_REASONS[reason] || reason;
}
export function getAvailabilityLabel(status) {
    return AVAILABILITY_STATUSES[status] || status;
}
export function getSubstatusLabel(substatus) {
    return USER_SUBSTATUSES[substatus] || substatus;
}
//# sourceMappingURL=api-client.js.map