// Positive allowlist: native imported fixtures verified by replay. Future fixtures remain disabled.
const verified = new Set([86, 95, 100, 101, 107, 108, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 140, 141, 146, 147, 148, 149, 151, 152, 153, 155, 156, 158, 159, 162, 169, 171, 173, 186, 187, 190, 193, 197, 198, 222, 235, 245, 248, 250, 257, 259, 272]);
export const canSolveBandage = entry => Boolean(entry?.id?.startsWith('bandaged-') && verified.has(entry.sourceId));
