// Exact Stage 3 cloud-cleanup identities. Never infer deletion from names or content.
export const STAGE3_SYNTHETIC_IDS=Object.freeze([
 '3d2974d5-2561-4e6d-a4de-a31dcb65494f',
 '16c82cc2-4657-4202-924e-27c1d447f73c',
 'ae223fa3-ec1c-4520-a30b-8433e7e58120',
 'a4a4f337-ffe1-4d87-a161-2e92921dc43c'
]);
const blocked=new Set(STAGE3_SYNTHETIC_IDS);
export const isStage3SyntheticId=id=>blocked.has(id);
