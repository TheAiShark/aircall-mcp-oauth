/**
 * Aircall MCP Server Constants
 */

// API Configuration
export const API_BASE_URL = "https://api.aircall.io/v1";

// Response limits
export const CHARACTER_LIMIT = 25000;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

// Rate limiting (Aircall allows 60 requests/minute)
export const RATE_LIMIT_PER_MINUTE = 60;

// Timeout for API requests (30 seconds)
export const REQUEST_TIMEOUT = 30000;

// OAuth Configuration
export const TOKEN_EXPIRY_HOURS = 24 * 7; // 7 days

// Missed call reasons (from Aircall API)
export const MISSED_CALL_REASONS: Record<string, string> = {
  out_of_opening_hours: "Out of Opening Hours",
  short_abandoned: "Short Abandoned (caller hung up quickly)",
  abandoned_in_ivr: "Abandoned in IVR",
  abandoned_in_classic: "Abandoned in Queue",
  no_available_agent: "No Available Agent",
  agents_did_not_answer: "Agents Did Not Answer"
};

// User availability statuses
export const AVAILABILITY_STATUSES: Record<string, string> = {
  available: "Available - Ready to take calls",
  offline: "Offline - Not logged in",
  do_not_disturb: "Do Not Disturb",
  in_call: "In Call",
  after_call_work: "After Call Work (wrap-up)",
  custom: "Custom Hours"
};

// User substatuses (when unavailable)
export const USER_SUBSTATUSES: Record<string, string> = {
  always_opened: "Always Open",
  always_closed: "Always Closed",
  out_for_lunch: "Out for Lunch",
  on_a_break: "On a Break",
  in_training: "In Training",
  doing_back_office: "Back Office",
  other: "Other"
};
