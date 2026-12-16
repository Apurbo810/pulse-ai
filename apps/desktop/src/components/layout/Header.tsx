import { useLocation } from "react-router-dom";

import { navigation } from "@/constants/navigation";

export default function Header() {
  const { pathname } = useLocation();

  const current = navigation.find((item) =>
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <header className="flex h-16 items-center justify-between border-b bg-background px-6">
      <div>
        <h2 className="text-xl font-semibold">{current?.title ?? "Pulse AI"}</h2>
        {pathname === "/" && (
          <p className="text-sm text-muted-foreground">Welcome to Pulse AI</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="h-2 w-2 rounded-full bg-green-500" />
        <span className="text-sm text-muted-foreground">Development Build</span>
      </div>
    </header>
  );
}
