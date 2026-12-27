import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";

export default function LearnLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-svh w-full max-w-3xl flex-col p-4 sm:p-6"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <BrandMark />
        <LocaleSwitcher />
      </div>
      {children}
    </main>
  );
}
