/* eslint-disable @typescript-eslint/no-explicit-any -- Dynamic SQL projections/joins are mapped and validated by pharmacy-service; native wire contracts must also accept newer RPCs absent from a generated schema snapshot. */
/** Native application identity. Credentials remain in HTTP-only cookies. */
export interface User {
  id: string;
  email?: string;
  aud: string;
  role?: string;
  created_at: string;
  email_confirmed_at?: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
}
export interface Session {
  user: User;
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at?: number;
  token_type: string;
}
export type AuthChangeEvent =
  | "INITIAL_SESSION"
  | "SIGNED_IN"
  | "SIGNED_OUT"
  | "TOKEN_REFRESHED"
  | "USER_UPDATED"
  | "PASSWORD_RECOVERY";
export interface CloudHikeError {
  message: string;
  code?: string;
  details?: string;
  hint?: string;
}
export type QueryResult<T> =
  | { data: T; error: null; count: number | null }
  | { data: null; error: CloudHikeError; count: number | null };
/** Projection results can include joins/aliases assembled by the native adapter. */
export interface CloudHikeQuery<T> extends PromiseLike<QueryResult<T>> {
  select(columns?: string, options?: { count?: string; head?: boolean }): CloudHikeQuery<any[]>;
  eq(column: string, value: unknown): CloudHikeQuery<T>;
  neq(column: string, value: unknown): CloudHikeQuery<T>;
  gt(column: string, value: unknown): CloudHikeQuery<T>;
  gte(column: string, value: unknown): CloudHikeQuery<T>;
  lt(column: string, value: unknown): CloudHikeQuery<T>;
  lte(column: string, value: unknown): CloudHikeQuery<T>;
  ilike(column: string, value: unknown): CloudHikeQuery<T>;
  not(column: string, operator: string, value: unknown): CloudHikeQuery<T>;
  or(expression: string): CloudHikeQuery<T>;
  in(column: string, values: readonly unknown[]): CloudHikeQuery<T>;
  is(column: string, value: unknown): CloudHikeQuery<T>;
  order(column: string, options?: { ascending?: boolean }): CloudHikeQuery<T>;
  range(from: number, to: number): CloudHikeQuery<T>;
  limit(count: number): CloudHikeQuery<T>;
  insert(values: Record<string, unknown> | Record<string, unknown>[]): CloudHikeQuery<T>;
  update(values: Record<string, unknown>): CloudHikeQuery<T>;
  upsert(
    values: Record<string, unknown> | Record<string, unknown>[],
    options?: { onConflict?: string; ignoreDuplicates?: boolean },
  ): CloudHikeQuery<T>;
  delete(): CloudHikeQuery<T>;
  single(): CloudHikeQuery<T extends (infer Row)[] ? Row : T>;
  maybeSingle(): CloudHikeQuery<T extends (infer Row)[] ? Row : T>;
}
type FunctionResult<D, N extends string> = 0 extends 1 & D
  ? any
  : D extends { public: { Functions: infer F } }
    ? N extends keyof F
      ? F[N] extends { Returns: infer R }
        ? R
        : unknown
      : any
    : any;
type AuthResult<T> = { data: T; error: CloudHikeError | null };
export interface CloudHikeAuth {
  getSession(): Promise<AuthResult<{ session: Session | null }>>;
  getUser(): Promise<AuthResult<{ user: User | null }>>;
  signInWithPassword(values: {
    email: string;
    password: string;
  }): Promise<AuthResult<{ user: User | null; session: Session | null }>>;
  signUp(values: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown>; emailRedirectTo?: string };
  }): Promise<AuthResult<{ user: User | null; session: Session | null }>>;
  signInWithOAuth(values: {
    provider: "google";
    options?: { redirectTo?: string };
  }): Promise<QueryResult<{ url: string }>>;
  resetPasswordForEmail(
    email: string,
    options?: { redirectTo?: string },
  ): Promise<AuthResult<unknown>>;
  updateUser(values: { password: string }): Promise<AuthResult<{ user: User | null }>>;
  signOut(options?: { scope?: string }): Promise<{ error: CloudHikeError | null }>;
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
}
export interface CloudHikeClient<D = any> {
  from(table: string): CloudHikeQuery<any[]>;
  rpc<N extends string>(
    name: N,
    args?: Record<string, unknown>,
    offline?: { userId: string; shiftId?: string | null },
  ): Promise<QueryResult<FunctionResult<D, N>>>;
  auth: CloudHikeAuth & {
    admin: {
      getUserById(id: string): Promise<AuthResult<{ user: User | null }>>;
      createUser(input: Record<string, unknown>): Promise<AuthResult<{ user: User | null }>>;
      updateUserById(
        id: string,
        input: Record<string, unknown>,
      ): Promise<AuthResult<{ user: User | null }>>;
      deleteUser(id: string): Promise<AuthResult<{ user: User | null }>>;
      generateLink(
        input: Record<string, unknown>,
      ): Promise<QueryResult<{ user: User | null; properties: { action_link: string } }>>;
    };
  };
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Blob | ArrayBuffer | Uint8Array,
        options?: { contentType?: string; upsert?: boolean },
      ): Promise<QueryResult<{ path: string }>>;
      createSignedUrl(path: string, seconds: number): Promise<QueryResult<{ signedUrl: string }>>;
      createSignedUrls(
        paths: string[],
        seconds: number,
      ): Promise<QueryResult<{ path: string; signedUrl: string; error: string | null }[]>>;
      remove(paths: string[]): Promise<QueryResult<unknown>>;
    };
  };
}
