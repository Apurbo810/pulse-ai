// apps/desktop/src/features/shared/ComingSoonPage.tsx

export default function ComingSoonPage({ title }: { title: string }) {
  return (
    <div className="space-y-2 p-6">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-muted-foreground">
        {title === "Page not found" ? "This page does not exist." : "This feature is not built yet."}
      </p>
    </div>
  );
}