/**
 * OAuth 2.0 Implementation for Aircall MCP Server
 * 
 * This implements a simple OAuth 2.0 Authorization Code flow
 * that works with ChatGPT Custom GPTs and Claude.
 */

import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { TOKEN_EXPIRY_HOURS } from "./constants.js";

// ============================================
// CONFIGURATION
// ============================================

// These should be set via environment variables
const getConfig = () => ({
  clientId: process.env.OAUTH_CLIENT_ID || "aircall-mcp",
  clientSecret: process.env.OAUTH_CLIENT_SECRET || "",
  jwtSecret: process.env.JWT_SECRET || process.env.OAUTH_CLIENT_SECRET || "",
  baseUrl: process.env.BASE_URL || "http://localhost:3000"
});

// In-memory store for authorization codes (in production, use Redis/DB)
const authorizationCodes = new Map<string, {
  clientId: string;
  redirectUri: string;
  scope: string;
  expiresAt: number;
}>();

// ============================================
// TYPES
// ============================================

export interface TokenPayload {
  sub: string;       // Subject (client identifier)
  iat: number;       // Issued at
  exp: number;       // Expiration
  scope: string;     // Scopes granted
  jti: string;       // Unique token ID
}

export interface OAuthError {
  error: string;
  error_description: string;
}

// ============================================
// AUTHORIZATION CODE FLOW
// ============================================

/**
 * Generate an authorization code for the OAuth flow
 */
export function generateAuthorizationCode(
  clientId: string,
  redirectUri: string,
  scope: string = "read write"
): string {
  const code = uuidv4();
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
  
  authorizationCodes.set(code, {
    clientId,
    redirectUri,
    scope,
    expiresAt
  });
  
  // Clean up expired codes
  cleanupExpiredCodes();
  
  return code;
}

/**
 * Validate an authorization code and return associated data
 */
export function validateAuthorizationCode(
  code: string,
  clientId: string,
  redirectUri: string
): { valid: true; scope: string } | { valid: false; error: OAuthError } {
  const codeData = authorizationCodes.get(code);
  
  if (!codeData) {
    return {
      valid: false,
      error: {
        error: "invalid_grant",
        error_description: "Authorization code not found or expired"
      }
    };
  }
  
  if (codeData.expiresAt < Date.now()) {
    authorizationCodes.delete(code);
    return {
      valid: false,
      error: {
        error: "invalid_grant",
        error_description: "Authorization code has expired"
      }
    };
  }
  
  if (codeData.clientId !== clientId) {
    return {
      valid: false,
      error: {
        error: "invalid_client",
        error_description: "Client ID mismatch"
      }
    };
  }
  
  if (codeData.redirectUri !== redirectUri) {
    return {
      valid: false,
      error: {
        error: "invalid_grant",
        error_description: "Redirect URI mismatch"
      }
    };
  }
  
  // Code is valid - delete it (one-time use)
  authorizationCodes.delete(code);
  
  return { valid: true, scope: codeData.scope };
}

/**
 * Clean up expired authorization codes
 */
function cleanupExpiredCodes(): void {
  const now = Date.now();
  for (const [code, data] of authorizationCodes) {
    if (data.expiresAt < now) {
      authorizationCodes.delete(code);
    }
  }
}

// ============================================
// TOKEN GENERATION & VALIDATION
// ============================================

/**
 * Generate an access token
 */
export function generateAccessToken(scope: string = "read write"): string {
  const config = getConfig();
  
  if (!config.jwtSecret) {
    throw new Error("JWT_SECRET or OAUTH_CLIENT_SECRET must be set");
  }
  
  const payload: Omit<TokenPayload, "iat" | "exp"> = {
    sub: config.clientId,
    scope,
    jti: uuidv4()
  };
  
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: `${TOKEN_EXPIRY_HOURS}h`
  });
}

/**
 * Validate an access token
 */
export function validateAccessToken(token: string): 
  | { valid: true; payload: TokenPayload }
  | { valid: false; error: string } {
  const config = getConfig();
  
  if (!config.jwtSecret) {
    return { valid: false, error: "Server configuration error" };
  }
  
  try {
    const payload = jwt.verify(token, config.jwtSecret) as TokenPayload;
    return { valid: true, payload };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return { valid: false, error: "Token has expired" };
    }
    if (error instanceof jwt.JsonWebTokenError) {
      return { valid: false, error: "Invalid token" };
    }
    return { valid: false, error: "Token validation failed" };
  }
}

/**
 * Extract bearer token from Authorization header
 */
export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  
  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return null;
  }
  
  return parts[1];
}

// ============================================
// CLIENT VALIDATION
// ============================================

/**
 * Validate client credentials
 */
export function validateClientCredentials(
  clientId: string,
  clientSecret: string
): boolean {
  const config = getConfig();
  return clientId === config.clientId && clientSecret === config.clientSecret;
}

/**
 * Validate client ID only (for authorization endpoint)
 */
export function validateClientId(clientId: string): boolean {
  const config = getConfig();
  return clientId === config.clientId;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Build authorization URL with error
 */
export function buildErrorRedirect(
  redirectUri: string,
  error: string,
  errorDescription: string,
  state?: string
): string {
  const url = new URL(redirectUri);
  url.searchParams.set("error", error);
  url.searchParams.set("error_description", errorDescription);
  if (state) url.searchParams.set("state", state);
  return url.toString();
}

/**
 * Build authorization URL with code
 */
export function buildSuccessRedirect(
  redirectUri: string,
  code: string,
  state?: string
): string {
  const url = new URL(redirectUri);
  url.searchParams.set("code", code);
  if (state) url.searchParams.set("state", state);
  return url.toString();
}

/**
 * Get OAuth configuration for documentation
 */
export function getOAuthConfig() {
  const config = getConfig();
  return {
    authorization_endpoint: `${config.baseUrl}/oauth/authorize`,
    token_endpoint: `${config.baseUrl}/oauth/token`,
    scopes_supported: ["read", "write", "read write"],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    token_endpoint_auth_methods_supported: ["client_secret_post"]
  };
}
