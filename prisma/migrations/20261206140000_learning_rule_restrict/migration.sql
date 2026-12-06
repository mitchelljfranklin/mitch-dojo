-- A learning rule must not silently become "any rank" or disappear when a
-- discipline/ladder entry is deleted. Restrict those deletes; the admin must
-- remove the rule first.
ALTER TABLE "learning_page_rules" DROP CONSTRAINT "learning_page_rules_disciplineId_fkey";
ALTER TABLE "learning_page_rules" DROP CONSTRAINT "learning_page_rules_minimumBeltId_fkey";

ALTER TABLE "learning_page_rules" ADD CONSTRAINT "learning_page_rules_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_page_rules" ADD CONSTRAINT "learning_page_rules_minimumBeltId_fkey" FOREIGN KEY ("minimumBeltId") REFERENCES "belt_range_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
