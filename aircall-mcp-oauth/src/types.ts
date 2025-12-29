/**
 * Aircall API TypeScript Type Definitions
 */

// ============================================
// USER TYPES
// ============================================

export interface AircallUser {
  id: number;
  direct_link: string;
  name: string;
  email: string;
  available: boolean;
  availability_status: "available" | "custom" | "unavailable";
  substatus?: string;
  created_at: string;
  time_zone: string;
  language: string;
  wrap_up_time: number;
  extension?: string;
  numbers?: AircallNumber[];
}

export interface UserAvailability {
  id: number;
  availability: "available" | "offline" | "do_not_disturb" | "in_call" | "after_call_work";
}

// ============================================
// CALL TYPES
// ============================================

export interface AircallCall {
  id: number;
  sid?: string;
  direct_link: string;
  direction: "inbound" | "outbound";
  status: "initial" | "answered" | "done";
  missed_call_reason?: string | null;
  started_at: number;
  answered_at: number | null;
  ended_at: number;
  duration: number;
  voicemail?: string | null;
  recording?: string | null;
  asset?: string | null;
  raw_digits: string;
  user?: AircallUser | null;
  contact?: AircallContact | null;
  archived: boolean;
  assigned_to?: AircallUser | null;
  transferred_by?: AircallUser | null;
  transferred_to?: AircallUser | null;
  number?: AircallNumber;
  comments?: CallComment[];
  tags?: CallTag[];
  teams?: AircallTeam[];
}

export interface CallComment {
  id: number;
  content: string;
  posted_at: number;
  posted_by?: AircallUser | null;
}

export interface CallTag {
  id: number;
  name: string;
  created_at: number;
  tagged_by?: AircallUser | null;
}

// ============================================
// AI / CONVERSATION INTELLIGENCE TYPES
// ============================================

export interface Transcription {
  call_id: number;
  utterances: TranscriptionUtterance[];
}

export interface TranscriptionUtterance {
  participant_type: "user" | "contact" | "voice_virtual_agent";
  participant_id?: number;
  participant_name?: string;
  text: string;
  start_time: number;
  end_time: number;
}

export interface CallSummary {
  call_id: number;
  summary: string;
}

export interface CallSentiments {
  call_id: number;
  overall_sentiment: "positive" | "negative" | "neutral";
  agent_sentiment?: "positive" | "negative" | "neutral";
  customer_sentiment?: "positive" | "negative" | "neutral";
  details?: SentimentDetail[];
}

export interface SentimentDetail {
  segment: string;
  sentiment: "positive" | "negative" | "neutral";
  confidence: number;
}

export interface CallTopics {
  call_id: number;
  topics: string[];
}

export interface ActionItems {
  call_id: number;
  action_items: ActionItem[];
}

export interface ActionItem {
  description: string;
  assignee?: string;
  due_date?: string;
}

// ============================================
// NUMBER TYPES
// ============================================

export interface AircallNumber {
  id: number;
  direct_link: string;
  name: string;
  digits: string;
  created_at: string;
  country: string;
  time_zone: string;
  open: boolean;
  availability_status: "available" | "custom" | "unavailable";
  is_ivr: boolean;
  live_recording_activated: boolean;
  priority?: number | null;
  messages?: NumberMessages;
}

export interface NumberMessages {
  welcome?: string;
  waiting?: string;
  ivr?: string;
  voicemail?: string;
  closed?: string;
  callback_later?: string;
  unanswered_call?: string;
  after_hours?: string;
  ringing_tone?: string;
}

// ============================================
// TEAM TYPES
// ============================================

export interface AircallTeam {
  id: number;
  direct_link: string;
  name: string;
  created_at: string;
  users?: AircallUser[];
}

// ============================================
// CONTACT TYPES
// ============================================

export interface AircallContact {
  id: number;
  direct_link: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  phone_numbers?: ContactPhone[];
  emails?: ContactEmail[];
  created_at: string;
  updated_at: string;
}

export interface ContactPhone {
  id: number;
  label: string;
  value: string;
}

export interface ContactEmail {
  id: number;
  label: string;
  value: string;
}

// ============================================
// TAG TYPES
// ============================================

export interface AircallTag {
  id: number;
  direct_link: string;
  name: string;
  color?: string;
  description?: string;
  created_at: string;
}

// ============================================
// API RESPONSE TYPES
// ============================================

export interface PaginatedResponse<T> {
  meta: {
    count: number;
    total: number;
    current_page: number;
    per_page: number;
    next_page_link: string | null;
    previous_page_link: string | null;
  };
}

export interface UsersResponse extends PaginatedResponse<AircallUser> {
  users: AircallUser[];
}

export interface CallsResponse extends PaginatedResponse<AircallCall> {
  calls: AircallCall[];
}

export interface TeamsResponse extends PaginatedResponse<AircallTeam> {
  teams: AircallTeam[];
}

export interface NumbersResponse extends PaginatedResponse<AircallNumber> {
  numbers: AircallNumber[];
}

export interface ContactsResponse extends PaginatedResponse<AircallContact> {
  contacts: AircallContact[];
}

export interface TagsResponse extends PaginatedResponse<AircallTag> {
  tags: AircallTag[];
}

export interface AvailabilitiesResponse extends PaginatedResponse<UserAvailability> {
  users: UserAvailability[];
}

// ============================================
// ANALYTICS TYPES (Computed)
// ============================================

export interface CallStats {
  total_calls: number;
  inbound_calls: number;
  outbound_calls: number;
  answered_calls: number;
  missed_calls: number;
  average_duration_seconds: number;
  average_talk_time_seconds: number;
  total_duration_seconds: number;
  missed_call_breakdown: Record<string, number>;
}

export interface UserPerformance {
  user_id: number;
  user_name: string;
  user_email: string;
  total_calls: number;
  inbound_calls: number;
  outbound_calls: number;
  answered_calls: number;
  missed_calls: number;
  average_duration_seconds: number;
  availability_status: string;
  substatus?: string;
}
