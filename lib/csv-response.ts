const CSV_CONTENT_TYPE = "text/csv; charset=utf-8";

// Auth-protected exports contain student and staff records, so every CSV
// download must forbid browser and intermediary caches.
export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": CSV_CONTENT_TYPE,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
