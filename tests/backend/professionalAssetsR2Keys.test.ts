/**
 * R2 object key structure for professional stamp/signature uploads.
 * Run: cd backend && deno test --allow-read tests/backend/professionalAssetsR2Keys.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildAvatarObjectKey,
  buildProfessionalObjectKey,
} from "../../backend/shared/services/r2StorageService.ts";

Deno.test("buildProfessionalObjectKey - doctor stamp png", () => {
  const k = buildProfessionalObjectKey("user-1", "doctor", "stamp", "png");
  assertEquals(k, "professional/user-1/doctor-stamp.png");
});

Deno.test("buildProfessionalObjectKey - pharmacist signature strips leading dot on ext", () => {
  const k = buildProfessionalObjectKey("abc", "pharmacist", "signature", ".JPG");
  assertEquals(k, "professional/abc/pharmacist-signature.jpg");
});

Deno.test("buildProfessionalObjectKey - empty ext defaults to png", () => {
  const k = buildProfessionalObjectKey("x", "doctor", "stamp", "");
  assertEquals(k, "professional/x/doctor-stamp.png");
});

Deno.test("buildAvatarObjectKey", () => {
  assertEquals(
    buildAvatarObjectKey("u-1", "webp"),
    "avatars/u-1/avatar.webp",
  );
});
