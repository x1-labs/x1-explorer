/** The first byte of a version 1 transaction, and of its message. */
const V1_PREFIX = 0x81;
const SIGNATURE_LENGTH = 64;

/** Legacy and version 0 transactions must fit in one packet (1232 bytes). Version 1 can be larger. */
export const MAX_V1_TRANSACTION_SIZE = 4096;

export function hasV1Prefix(bytes: Uint8Array): boolean {
    return bytes[0] === V1_PREFIX;
}

/** Version 1 puts the message first and the signatures last, with no signature count. */
export function splitV1Transaction(bytes: Uint8Array): { rawMessage: Uint8Array; signatures: Uint8Array[] } {
    const numSignatures = bytes[1];
    const messageLength = bytes.length - numSignatures * SIGNATURE_LENGTH;
    if (!(messageLength > 0)) {
        throw new Error('Version 1 transaction is too short for its signatures');
    }
    const signatures = Array.from({ length: numSignatures }, (_, i) => {
        const start = messageLength + i * SIGNATURE_LENGTH;
        return bytes.slice(start, start + SIGNATURE_LENGTH);
    });
    return { rawMessage: bytes.slice(0, messageLength), signatures };
}
