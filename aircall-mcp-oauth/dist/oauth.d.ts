/**
 * OAuth 2.0 Implementation for Aircall MCP Server
 *
 * This implements a simple OAuth 2.0 Authorization Code flow
 * that works with ChatGPT Custom GPTs and Claude.
 */
export interface TokenPayload {
    sub: string;
    iat: number;
    exp: number;
    scope: string;
    jti: string;
}
export interface OAuthError {
    error: string;
    error_description: string;
}
/**
 * Generate an authorization code for the OAuth flow
 */
export declare function generateAuthorizationCode(clientId: string, redirectUri: string, scope?: string): string;
/**
 * Validate an authorization code and return associated data
 */
export declare function validateAuthorizationCode(code: string, clientId: string, redirectUri: string): {
    valid: true;
    scope: string;
} | {
    valid: false;
    error: OAuthError;
};
/**
 * Generate an access token
 */
export declare function generateAccessToken(scope?: string): string;
/**
 * Validate an access token
 */
export declare function validateAccessToken(token: string): {
    valid: true;
    payload: TokenPayload;
} | {
    valid: false;
    error: string;
};
/**
 * Extract bearer token from Authorization header
 */
export declare function extractBearerToken(authHeader: string | undefined): string | null;
/**
 * Validate client credentials
 */
export declare function validateClientCredentials(clientId: string, clientSecret: string): boolean;
/**
 * Validate client ID only (for authorization endpoint)
 */
export declare function validateClientId(clientId: string): boolean;
/**
 * Build authorization URL with error
 */
export declare function buildErrorRedirect(redirectUri: string, error: string, errorDescription: string, state?: string): string;
/**
 * Build authorization URL with code
 */
export declare function buildSuccessRedirect(redirectUri: string, code: string, state?: string): string;
/**
 * Get OAuth configuration for documentation
 */
export declare function getOAuthConfig(): {
    authorization_endpoint: string;
    token_endpoint: string;
    scopes_supported: string[];
    response_types_supported: string[];
    grant_types_supported: string[];
    token_endpoint_auth_methods_supported: string[];
};
//# sourceMappingURL=oauth.d.ts.map