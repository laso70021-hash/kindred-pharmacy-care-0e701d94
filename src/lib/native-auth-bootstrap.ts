export interface NativeAuthBootstrap {
  profile: Record<string, any> | null;
  roles: string[];
  password_required: boolean | null;
}
let state: { id: string; at: number; data: NativeAuthBootstrap } | null = null;
export function setNativeBootstrap(id: string | null, data?: NativeAuthBootstrap) {
  state = id && data ? { id, at: Date.now(), data } : null;
}
export function nativeBootstrap(id: string) {
  return state?.id === id && Date.now() - state.at < 5000 ? state.data : null;
}
