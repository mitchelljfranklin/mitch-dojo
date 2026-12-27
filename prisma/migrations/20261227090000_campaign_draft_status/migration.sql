-- Campaigns can be saved as drafts and queued later. Drafts are excluded from
-- the scheduler (processCampaigns only drains QUEUED/SENDING).
ALTER TYPE "CampaignStatus" ADD VALUE 'DRAFT';
