-- CreateEnum
CREATE TYPE "SignupList" AS ENUM ('asoebi', 'groomsmen');

-- CreateEnum
CREATE TYPE "SignupStatus" AS ENUM ('Pending', 'Confirmed', 'Declined');

-- CreateTable
CREATE TABLE "Guest" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Others',
    "source" TEXT NOT NULL DEFAULT '',
    "plusOne" INTEGER NOT NULL DEFAULT 0,
    "asoebi" BOOLEAN NOT NULL DEFAULT false,
    "groomsmen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rsvp" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "guestId" TEXT,
    "name" TEXT NOT NULL,
    "attending" BOOLEAN NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "country" TEXT,
    "otherCountry" TEXT,
    "traditional" BOOLEAN NOT NULL DEFAULT false,
    "white" BOOLEAN NOT NULL DEFAULT false,
    "plusOneName" TEXT,
    "arrival" TEXT,
    "departure" TEXT,
    "notes" TEXT,
    "relationship" TEXT,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Rsvp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Signup" (
    "id" TEXT NOT NULL,
    "list" "SignupList" NOT NULL,
    "guestId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "whatsapp" TEXT NOT NULL,
    "events" TEXT NOT NULL,
    "status" "SignupStatus" NOT NULL DEFAULT 'Pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Signup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Guest_code_key" ON "Guest"("code");

-- CreateIndex
CREATE INDEX "Guest_createdAt_idx" ON "Guest"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Rsvp_number_key" ON "Rsvp"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Rsvp_guestId_key" ON "Rsvp"("guestId");

-- CreateIndex
CREATE INDEX "Rsvp_createdAt_idx" ON "Rsvp"("createdAt");

-- CreateIndex
CREATE INDEX "Signup_list_createdAt_idx" ON "Signup"("list", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Signup_list_code_key" ON "Signup"("list", "code");

-- AddForeignKey
ALTER TABLE "Rsvp" ADD CONSTRAINT "Rsvp_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Signup" ADD CONSTRAINT "Signup_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
