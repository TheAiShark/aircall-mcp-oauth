/**
 * Aircall API Client
 * Handles all HTTP communication with Aircall's REST API
 */
import type { AircallCall, AircallUser, AircallTeam, AircallNumber, CallStats, UserPerformance, UsersResponse, CallsResponse, TeamsResponse, NumbersResponse, ContactsResponse, TagsResponse, AvailabilitiesResponse, Transcription, CallSummary, CallSentiments, CallTopics, ActionItems, UserAvailability } from "./types.js";
/**
 * Initialize the API client with Basic Auth credentials
 */
export declare function initializeApiClient(apiId: string, apiToken: string): void;
/**
 * Check if API client is initialized
 */
export declare function isApiClientInitialized(): boolean;
/**
 * Handle API errors with actionable messages
 */
export declare function handleApiError(error: unknown): string;
export declare function listCalls(params: {
    from?: number;
    to?: number;
    order?: "asc" | "desc";
    page?: number;
    per_page?: number;
    fetch_contact?: boolean;
}): Promise<CallsResponse>;
export declare function searchCalls(params: {
    from?: number;
    to?: number;
    direction?: "inbound" | "outbound";
    user_id?: number;
    phone_number?: string;
    tags?: number[];
    order?: "asc" | "desc";
    page?: number;
    per_page?: number;
    fetch_contact?: boolean;
}): Promise<CallsResponse>;
export declare function getCall(callId: number, fetchContact?: boolean): Promise<{
    call: AircallCall;
}>;
export declare function getMissedCalls(params: {
    from?: number;
    to?: number;
    page?: number;
    per_page?: number;
}): Promise<AircallCall[]>;
export declare function getTranscription(callId: number): Promise<Transcription>;
export declare function getSummary(callId: number): Promise<CallSummary>;
export declare function getSentiments(callId: number): Promise<CallSentiments>;
export declare function getTopics(callId: number): Promise<CallTopics>;
export declare function getActionItems(callId: number): Promise<ActionItems>;
export declare function listUsers(params?: {
    from?: number;
    to?: number;
    order?: "asc" | "desc";
    page?: number;
    per_page?: number;
}): Promise<UsersResponse>;
export declare function getUser(userId: number): Promise<{
    user: AircallUser;
}>;
export declare function getUserAvailabilities(params?: {
    page?: number;
    per_page?: number;
}): Promise<AvailabilitiesResponse>;
export declare function getUserAvailability(userId: number): Promise<{
    availability: string;
}>;
export declare function updateUserStatus(userId: number, status: "available" | "custom" | "unavailable", substatus?: string): Promise<{
    user: AircallUser;
}>;
export declare function listTeams(params?: {
    order?: "asc" | "desc";
    page?: number;
    per_page?: number;
}): Promise<TeamsResponse>;
export declare function getTeam(teamId: number): Promise<{
    team: AircallTeam;
}>;
export declare function listNumbers(params?: {
    page?: number;
    per_page?: number;
}): Promise<NumbersResponse>;
export declare function getNumber(numberId: number): Promise<{
    number: AircallNumber;
}>;
export declare function listContacts(params?: {
    from?: number;
    to?: number;
    order?: "asc" | "desc";
    page?: number;
    per_page?: number;
}): Promise<ContactsResponse>;
export declare function searchContacts(params: {
    phone_number?: string;
    email?: string;
    page?: number;
    per_page?: number;
}): Promise<ContactsResponse>;
export declare function listTags(params?: {
    page?: number;
    per_page?: number;
}): Promise<TagsResponse>;
export declare function calculateCallStats(calls: AircallCall[]): CallStats;
export declare function calculateUserPerformance(calls: AircallCall[], users: AircallUser[], availabilities: UserAvailability[]): UserPerformance[];
export declare function formatDuration(seconds: number): string;
export declare function formatTimestamp(unixTimestamp: number): string;
export declare function getMissedCallReasonLabel(reason: string): string;
export declare function getAvailabilityLabel(status: string): string;
export declare function getSubstatusLabel(substatus: string): string;
//# sourceMappingURL=api-client.d.ts.map