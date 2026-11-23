-- Prevent two active assignments for the same complaint, even under concurrent writes.
CREATE UNIQUE INDEX "assignments_one_active_per_complaint"
ON "assignments" ("complaintId") WHERE "status" IN ('ASSIGNED', 'ACCEPTED', 'IN_PROGRESS');

ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
