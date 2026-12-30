# Documents

The school's agreement documents — the policies members read and sign
([Compliance guide](../user-guides/compliance) covers the full signing flow).
The set is **yours to manage**: the three seeded starters (privacy notice,
informed consent, safety expectations) are placeholders to replace, and you
can add, rename, disable, or delete documents freely. Re-running the seed
never recreates a renamed or deleted starter.

The count is deliberately not fixed — some schools need one form, some need
five. Each document is:

- **Titled** — the title IS the document's name everywhere: the member
  portal's Documents & consent card, the student record's compliance card,
  and the printed form's header
- **Markdown-bodied** — headings, paragraphs, bold/italic, links, lists,
  quotes, code, and tables; rendered on the portal and in the printable PDF.
  The editor's **Preview** tab shows the formatted document before you save
- **Versioned** — every save creates a new version (seeded/new documents
  start at version 0, so your first edit reads as version 1). Saving means
  every member must re-sign the new version; prior versions and signatures
  stay as history

## Managing documents

1. Go to **Admin → Documents**.
2. Use **Add document** for a new agreement (title + body) — it goes live
   for members immediately at version 0.
3. Edit any document's title/body and **Save as version N+1** — a re-sign
   is required from every member.
4. **Disable** to hide a document from members without deleting it (existing
   signatures are preserved).
5. **Delete** to remove a document and all of its versions and signatures
   permanently (with confirmation).

Version history per document shows each saved version, when it was created,
who saved it, and how many members signed it.

### Document cards and the editor

Each document card shows its current version, an explicit **Enabled** or
**Disabled** badge, a **Last updated by · date** line from the latest saved
version, and a concise signature count (with a **need re-sign** count appended
only when signatures are against an older version). The card body shows a
rendered preview by default; **Edit
document** opens the title/Markdown editor and **Preview document** returns to
the rendered view without saving. The editor explains that saving creates a new
immutable version and warns how many members who signed the current version
will need to re-sign. Deleting a document that already has signatures includes
an extra warning that compliance records recalculate for affected members. The
page header links to **New document** (the add form) and, when the role can view
students, to the [Compliance](../user-guides/compliance) report.

::: tip Replace the placeholders before go-live
The seeded documents contain generic placeholder text. Edit and save each
one — your wording becomes version 1, which is what members sign.
:::

Requires `settings:manage`. Changes are audited.
