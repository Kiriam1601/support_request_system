-- 1. Trang thai NEW thi assignee_id va official_priority phai NULL; tu ASSIGNED tro di phai NOT NULL
ALTER TABLE "tickets"
ADD CONSTRAINT "chk_tickets_status_assignment"
CHECK (
  ("status" = 'NEW' AND "assignee_id" IS NULL AND "official_priority" IS NULL)
  OR
  ("status" <> 'NEW' AND "assignee_id" IS NOT NULL AND "official_priority" IS NOT NULL)
);

-- 2. Rang buoc khong rong sau trim va gioi han do dai
ALTER TABLE "tickets"
ADD CONSTRAINT "chk_tickets_title_length"
CHECK (char_length(btrim("title")) >= 1 AND char_length("title") <= 200);

ALTER TABLE "tickets"
ADD CONSTRAINT "chk_tickets_description_length"
CHECK (char_length(btrim("description")) >= 1 AND char_length("description") <= 5000);

ALTER TABLE "comments"
ADD CONSTRAINT "chk_comments_content_length"
CHECK (char_length(btrim("content")) >= 1 AND char_length("content") <= 5000);

-- 3. Chi cho phep dung 4 cap chuyen trang thai cua FSM
ALTER TABLE "status_histories"
ADD CONSTRAINT "chk_status_histories_valid_transition"
CHECK (
  ("from_status" = 'NEW' AND "to_status" = 'ASSIGNED')
  OR ("from_status" = 'ASSIGNED' AND "to_status" = 'IN_PROGRESS')
  OR ("from_status" = 'IN_PROGRESS' AND "to_status" = 'RESOLVED')
  OR ("from_status" = 'RESOLVED' AND "to_status" = 'CLOSED')
);

-- 4. Expression index thay cho index truc tiep tren effectivePriority
CREATE INDEX "idx_tickets_effective_priority"
ON "tickets" ((COALESCE("official_priority", "suggested_priority")));