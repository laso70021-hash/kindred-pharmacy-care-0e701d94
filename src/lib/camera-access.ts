export function cameraAccessMessage(error: unknown, secure = true, policyAllowed = true) {
  if (!secure)
    return "Live camera needs HTTPS or localhost. Open the secure site, or take or choose a photo below.";
  if (!policyAllowed)
    return "This browser window blocks live camera access. Open this page in Chrome, Edge or Safari, or take or choose a photo below.";
  const name = error && typeof error === "object" && "name" in error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError")
    return "Camera access was blocked. Allow Camera in this site's browser permissions and in your device's privacy settings, then retry. If you are using an in-app browser, open this page in Chrome, Edge or Safari. You can also take or choose a photo below.";
  if (name === "NotFoundError" || name === "DevicesNotFoundError")
    return "No camera was found. Connect a camera, or take or choose a photo below.";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError")
    return "The camera could not start. Close other apps or tabs using it, check your device's camera privacy settings, and retry. You can also take or choose a photo below.";
  return "Live camera could not start in this browser. Retry, open this page in Chrome, Edge or Safari, or take or choose a photo below.";
}

export function cameraPolicyAllowed() {
  const doc = document as Document & {
    permissionsPolicy?: { allowsFeature: (feature: string) => boolean };
    featurePolicy?: { allowsFeature: (feature: string) => boolean };
  };
  try {
    return (doc.permissionsPolicy ?? doc.featurePolicy)?.allowsFeature("camera") ?? true;
  } catch {
    return true;
  }
}
