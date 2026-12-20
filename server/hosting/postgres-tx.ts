import type { Sql, TransactionSql } from 'postgres';
import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import { requireRule, str } from './service.ts';
import type { HostingIdentity } from './service.ts';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function requireUuid(value: unknown, message: string, options?: { trim?: boolean }): string {
  if (options?.trim) {
    const id = str(value, 36);
    requireRule(isUuid(id), 'INVALID', message);
    return id.toLowerCase();
  }
  requireRule(isUuid(value), 'INVALID', message);
  return value.toLowerCase();
}

export type VerifyIdentity = (token: string) => Promise<HostingIdentity | null>;

export interface VerifyUuidIdentityOptions {
  deniedMessage: string;
  unavailableMessage?: string;
}

export async function verifyUuidIdentity(
  verify: VerifyIdentity,
  token: string,
  options: VerifyUuidIdentityOptions,
): Promise<string> {
  requireRule(typeof token === 'string' && token.length > 0, 'FORBIDDEN', options.deniedMessage);
  let identity: HostingIdentity | null;
  try {
    identity = await verify(token);
  } catch {
    throw new HostingRuleError('FORBIDDEN', options.unavailableMessage ?? options.deniedMessage);
  }
  requireRule(identity && isUuid(identity.subject), 'FORBIDDEN', options.deniedMessage);
  return identity.subject.toLowerCase();
}

export interface PostgresErrorInfo {
  code?: string;
  constraint_name?: string;
}

export function postgresErrorInfo(error: unknown): PostgresErrorInfo {
  return error && typeof error === 'object' ? (error as PostgresErrorInfo) : {};
}

export interface SqlStateErrorMessages {
  forbidden: string;
  transition: string;
  stale?: string;
}

export type PostgresTransactionRole =
  | { role: 'runtime'; subject: string }
  | { role: 'operator' };

export type PostgresTransactionOptions = PostgresTransactionRole & {
  serializable?: boolean;
  maxAttempts?: number;
  shouldRetry?: (error: PostgresErrorInfo) => boolean;
  retryExhaustedMessage?: string;
  requireDatabase?: string;
  databaseDeniedMessage?: string;
  sqlStateErrors?: SqlStateErrorMessages;
};

export async function runPostgresTransaction<T>(
  sql: Sql,
  options: PostgresTransactionOptions,
  work: (tx: TransactionSql) => Promise<T>,
): Promise<T> {
  const execute = async (tx: TransactionSql) => {
    if (options.requireDatabase) {
      const [db] = await tx<{ name: string }[]>`SELECT current_database() AS name`;
      requireRule(
        db?.name === options.requireDatabase,
        'FORBIDDEN',
        options.databaseDeniedMessage ?? 'Disposable qualification database required.',
      );
    }
    if (options.role === 'runtime') {
      await tx`SET LOCAL ROLE va_dunu_hosting_runtime`;
      await tx`SET LOCAL statement_timeout = '5s'`;
      await tx`SET LOCAL lock_timeout = '2s'`;
      await tx`SELECT set_config('va_dunu.subject', ${options.subject}, true)`;
    } else {
      await tx`SET LOCAL ROLE va_dunu_hosting_operator`;
      await tx`SET LOCAL statement_timeout = '5s'`;
      await tx`SET LOCAL lock_timeout = '2s'`;
    }
    return work(tx);
  };

  const attempts = options.serializable ? (options.maxAttempts ?? 3) : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return (options.serializable
        ? await sql.begin('isolation level serializable', execute)
        : await sql.begin(execute)) as T;
    } catch (error) {
      const info = postgresErrorInfo(error);
      const retry = Boolean(options.shouldRetry?.(info));
      if (retry && attempt < attempts - 1) continue;
      if (retry) {
        throw new HostingRuleError(
          'STALE',
          options.retryExhaustedMessage ?? 'Concurrent request; retry with the same key.',
        );
      }
      const sqlState = options.sqlStateErrors;
      if (sqlState) {
        if (info.code === '42501') throw new HostingRuleError('FORBIDDEN', sqlState.forbidden);
        if (sqlState.stale && (info.code === '23505' || info.code === '40001' || info.code === '40P01' || info.code === '55P03')) {
          throw new HostingRuleError('STALE', sqlState.stale);
        }
        if (info.code === '23514' || info.code === '23503' || (!sqlState.stale && info.code === '23505')) {
          throw new HostingRuleError('TRANSITION', sqlState.transition);
        }
      }
      throw error;
    }
  }
  throw new HostingRuleError('STALE', 'Concurrent request.');
}
