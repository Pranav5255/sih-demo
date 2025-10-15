import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../config/env';
import { JWTPayload, RefreshTokenPayload, AUTH_ERRORS } from '../types/auth';
import { logError, logInfo } from '../config/logger';

export class JWTUtils {
  private static readonly ACCESS_TOKEN_SECRET = config.jwt.secret;
  private static readonly REFRESH_TOKEN_SECRET = config.jwt.secret + '_refresh';
  private static readonly ACCESS_TOKEN_EXPIRES_IN = config.jwt.expiresIn;
  private static readonly REFRESH_TOKEN_EXPIRES_IN = config.jwt.refreshExpiresIn;

  /**
   * Generate an access token for a user
   */
  static generateAccessToken(payload: JWTPayload): string {
    try {
      const token = jwt.sign(payload, this.ACCESS_TOKEN_SECRET, {
        expiresIn: this.ACCESS_TOKEN_EXPIRES_IN,
        issuer: 'powergrid-ticketing',
        audience: 'powergrid-users',
      } as jwt.SignOptions);

      logInfo('Access token generated', { user_id: payload.user_id });
      return token;
    } catch (error) {
      logError(error as Error, { context: 'generateAccessToken', user_id: payload.user_id });
      throw new Error('Failed to generate access token');
    }
  }

  /**
   * Generate a refresh token for a user
   */
  static generateRefreshToken(payload: RefreshTokenPayload): string {
    try {
      const token = jwt.sign(payload, this.REFRESH_TOKEN_SECRET, {
        expiresIn: this.REFRESH_TOKEN_EXPIRES_IN,
        issuer: 'powergrid-ticketing',
        audience: 'powergrid-users',
      } as jwt.SignOptions);

      logInfo('Refresh token generated', { user_id: payload.user_id });
      return token;
    } catch (error) {
      logError(error as Error, { context: 'generateRefreshToken', user_id: payload.user_id });
      throw new Error('Failed to generate refresh token');
    }
  }

  /**
   * Verify and decode an access token
   */
  static verifyAccessToken(token: string): JWTPayload {
    try {
      const decoded = jwt.verify(token, this.ACCESS_TOKEN_SECRET, {
        issuer: 'powergrid-ticketing',
        audience: 'powergrid-users',
      }) as JWTPayload;

      return decoded;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw AUTH_ERRORS.TOKEN_EXPIRED;
      } else if (error instanceof jwt.JsonWebTokenError) {
        throw AUTH_ERRORS.TOKEN_INVALID;
      } else {
        logError(error as Error, { context: 'verifyAccessToken' });
        throw AUTH_ERRORS.TOKEN_INVALID;
      }
    }
  }

  /**
   * Verify and decode a refresh token
   */
  static verifyRefreshToken(token: string): RefreshTokenPayload {
    try {
      const decoded = jwt.verify(token, this.REFRESH_TOKEN_SECRET, {
        issuer: 'powergrid-ticketing',
        audience: 'powergrid-users',
      }) as RefreshTokenPayload;

      return decoded;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw AUTH_ERRORS.TOKEN_EXPIRED;
      } else if (error instanceof jwt.JsonWebTokenError) {
        throw AUTH_ERRORS.TOKEN_INVALID;
      } else {
        logError(error as Error, { context: 'verifyRefreshToken' });
        throw AUTH_ERRORS.TOKEN_INVALID;
      }
    }
  }

  /**
   * Extract token from Authorization header
   */
  static extractTokenFromHeader(authHeader: string | undefined): string | null {
    if (!authHeader) {
      return null;
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }

    return parts[1] || null;
  }

  /**
   * Generate a secure random token for password reset
   */
  static generateSecureToken(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Hash a token for secure storage
   */
  static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Verify a hashed token
   */
  static verifyHashedToken(token: string, hashedToken: string): boolean {
    const tokenHash = this.hashToken(token);
    return crypto.timingSafeEqual(Buffer.from(tokenHash), Buffer.from(hashedToken));
  }

  /**
   * Get token expiration time in seconds
   */
  static getTokenExpirationTime(token: string): number | null {
    try {
      const decoded = jwt.decode(token) as any;
      return decoded?.exp || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Check if token is expired
   */
  static isTokenExpired(token: string): boolean {
    const exp = this.getTokenExpirationTime(token);
    if (!exp) return true;
    
    return Date.now() >= exp * 1000;
  }

  /**
   * Get time until token expires (in seconds)
   */
  static getTimeUntilExpiration(token: string): number {
    const exp = this.getTokenExpirationTime(token);
    if (!exp) return 0;
    
    const timeUntilExp = exp - Math.floor(Date.now() / 1000);
    return Math.max(0, timeUntilExp);
  }
}