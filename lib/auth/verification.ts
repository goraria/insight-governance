import { HTTPError } from "nitro/h3";
import { isResourceServerOrigin } from "@gorth-com/principle/modules/http/resource-origin";
import { resourceServerSdk } from "@/lib/auth/resource-server";
import { createPlatformServiceVerification } from "@/modules/structure/platform-service-verification";
import { authUrl, nodeEnv } from "@/utils/environment";

export const {
  verifyServiceRequest,
  serviceTokenConfiguration,
  serviceAuthFailure,
  serviceResourceMetadata,
} = createPlatformServiceVerification({
  sdk: resourceServerSdk,
  HTTPError,
  isResourceServerOrigin,
  authUrl,
  nodeEnv,
  publicUnavailableErrors: ["machine_oauth_not_configured"],
});
