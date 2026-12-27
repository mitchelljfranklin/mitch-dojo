import { getTranslations } from "next-intl/server";
import { LogIn } from "lucide-react";

import { SubmitButton } from "@/components/ui/submit-button";

import { ssoSignInAction } from "./actions";

export type SsoButton = { id: string; label: string };

// One POST per provider — a plain form action, no client state needed.
// Auth.js handles the redirect to the IdP; failures bounce back with
// ?error= which the login page renders.
export async function SsoButtons({ providers }: { providers: SsoButton[] }) {
  const translate = await getTranslations("Auth.login");

  return (
    <div className="grid gap-2">
      {providers.map((provider) => (
        <form key={provider.id} action={ssoSignInAction}>
          <input type="hidden" name="provider" value={provider.id} />
          <SubmitButton
            variant="outline"
            className="w-full"
            icon={<LogIn className="size-4" aria-hidden="true" />}
          >
            {translate("ssoWith", { provider: provider.label })}
          </SubmitButton>
        </form>
      ))}
    </div>
  );
}
