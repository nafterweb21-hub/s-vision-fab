-- Terminal process access is mapped by designation instead of role.
-- The old "_ProcessProfileRoles" table is left in place (no longer read).
CREATE TABLE "_ProcessProfileDesignations" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ProcessProfileDesignations_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE INDEX "_ProcessProfileDesignations_B_index" ON "_ProcessProfileDesignations"("B");

ALTER TABLE "_ProcessProfileDesignations" ADD CONSTRAINT "_ProcessProfileDesignations_A_fkey" FOREIGN KEY ("A") REFERENCES "DesignationProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_ProcessProfileDesignations" ADD CONSTRAINT "_ProcessProfileDesignations_B_fkey" FOREIGN KEY ("B") REFERENCES "ProcessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
