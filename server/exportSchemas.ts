import { z } from "zod";
import { foreignTermsSchema } from "./foreignPayments.ts";
const text = (max = 250) => z.string().trim().max(max);
const positive = z.number().finite().positive().max(1e9);
const mass = positive.nullable();
export const bankSchema = z.object({
  id: text(80),
  currency: z.enum(["TRY", "EUR", "USD"]),
  bank: text(160),
  branch: text(160),
  beneficiary: text(250),
  iban: text(80),
  swift: text(32),
  confirmed: z.boolean(),
});
export const profileSchema = z
  .object({
    legalName: text(250),
    address: text(600),
    tax: text(100),
    registry: text(100),
    mersis: text(100),
    email: text(160),
    phone: text(100),
    loadingAddress: text(600),
    confirmed: z.boolean(),
    banks: z.array(bankSchema).max(20),
  })
  .strict();
export const templateSchema = z
  .object({
    title: text(100).min(1),
    bilingual: z.boolean(),
    showHS: z.boolean(),
    showBank: z.boolean(),
    showSerials: z.boolean(),
    showImages: z.boolean(),
    footer: text(2000),
  })
  .strict();
export const payloadSchema = z
  .object({
    type: z.enum(["PROFORMA", "INVOICE", "PACKING"]),
    documentNumber: text(60),
    date: z.union([z.literal(""), z.string().date()]),
    invoiceReference: text(120),
    issuer: profileSchema,
    buyer: z.object({
      name: text(250),
      address: text(600),
      country: text(100),
      tax: text(100),
      contact: text(160),
      email: text(160),
      phone: text(100),
    }),
    consignee: text(1000),
    deliveryType: text(160),
    deliveryPlace: text(250),
    loadingPlace: text(250),
    destination: text(250),
    deliveryDate: z.union([z.literal(""), z.string().date()]),
    truckPlate: text(120),
    containerNumber: text(120),
    sealNumber: text(120),
    paymentTerms: foreignTermsSchema,
    bankId: text(80),
    freight: z.number().finite().min(0).max(1e11),
    insurance: z.number().finite().min(0).max(1e11),
    discount: z.number().finite().min(0).max(1e11),
    overrideReason: text(1000),
    notes: text(5000),
    packingConfirmed: z.boolean(),
    shipmentIds: z.array(z.number().int().positive()).max(100),
    items: z
      .array(
        z.object({
          key: text(100).min(1),
          saleItemId: z.number().int().positive().nullable(),
          shipmentItemId: z.number().int().positive().nullable(),
          productId: z.number().int().positive(),
          code: text(100),
          name: text(500),
          description: text(6000),
          unit: text(20).min(1),
          kind: text(32),
          quantity: positive.nullable(),
          available: z.number().finite().min(0),
          unitPrice: z.number().finite().min(0).max(1e11).nullable(),
          netKg: mass,
          grossKg: mass,
          hsCode: text(32),
          serials: z.array(text(120).min(1)).max(1000),
          photos: z
            .array(
              z.object({
                id: z.number().int().positive(),
                caption: text(200),
                url: text(300),
                primary: z.number().int().min(0).max(1),
              }),
            )
            .max(12),
        }),
      )
      .min(1)
      .max(200),
    packages: z
      .array(
        z.object({
          key: text(100).min(1),
          label: text(160),
          kind: text(80),
          count: z.number().int().positive().max(1e6).nullable(),
          netKg: mass,
          grossKg: mass,
          lengthCm: mass,
          widthCm: mass,
          heightCm: mass,
          contents: z
            .array(z.object({ lineKey: text(100).min(1), quantity: positive }))
            .max(200),
        }),
      )
      .max(200),
    template: templateSchema,
  })
  .strict();
