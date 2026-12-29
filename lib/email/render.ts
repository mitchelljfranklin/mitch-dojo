import type { ReactElement } from "react";

const EMAIL_DOCUMENT_PREFIX =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">';

export async function renderEmail(component: ReactElement): Promise<string> {
  const reactDomServer = await import("react-dom/server");
  return `${EMAIL_DOCUMENT_PREFIX}${reactDomServer.renderToStaticMarkup(component)}`;
}
