-- Preserve every existing local-auth user while allowing GitHub-only accounts.
ALTER TABLE "User"
    ALTER COLUMN "passwordHash" DROP NOT NULL,
    ADD COLUMN "githubId" TEXT,
    ADD COLUMN "githubLogin" TEXT,
    ADD COLUMN "githubDisplayName" TEXT,
    ADD COLUMN "githubAvatarUrl" TEXT;

CREATE UNIQUE INDEX "User_githubId_key" ON "User"("githubId");

-- OAuth state contains only a digest. The PKCE verifier ciphertext is temporary.
CREATE TABLE "GitHubOAuthAttempt" (
    "id" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "codeVerifierCiphertext" TEXT NOT NULL,
    "encryptionIv" TEXT NOT NULL,
    "encryptionTag" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GitHubOAuthAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GitHubOAuthAttempt_stateHash_key" ON "GitHubOAuthAttempt"("stateHash");
CREATE INDEX "GitHubOAuthAttempt_expiresAt_idx" ON "GitHubOAuthAttempt"("expiresAt");

-- The browser receives the opaque raw value; the database retains its digest only.
CREATE TABLE "AuthExchangeCode" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthExchangeCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthExchangeCode_codeHash_key" ON "AuthExchangeCode"("codeHash");
CREATE INDEX "AuthExchangeCode_expiresAt_idx" ON "AuthExchangeCode"("expiresAt");

ALTER TABLE "AuthExchangeCode"
    ADD CONSTRAINT "AuthExchangeCode_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep existing matches and only replace the referential action.
ALTER TABLE "Match" DROP CONSTRAINT "Match_userId_fkey";
ALTER TABLE "Match"
    ADD CONSTRAINT "Match_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Match_userId_playedAt_idx" ON "Match"("userId", "playedAt");
