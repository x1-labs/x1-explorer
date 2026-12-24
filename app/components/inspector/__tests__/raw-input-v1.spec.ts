/**
 * @jest-environment node
 */
import base58 from 'bs58';
import * as nacl from 'tweetnacl';

import { getTransactionDataFromUserSuppliedBytes } from '../RawInputCard';

// A version 1 transaction from Solana mainnet, slot 485208148.
const V1_TRANSACTION =
    'gQEAAQ8AAABrLOuJw7R/+w9w9HyUiX3f/8GVC6RvB3SamvrZOJX19QACSGeirxbbF5N9EdJsyIPNAylmJ5jgNiwg62ixVJv+2FZwwiLAz3pl1DB92VsxRIlwkr85rvLhXsQVfXGC6xiKnIQ5AAAAAAAAAAAAAAAgAADPB+8TD60raqJ1SLLyS9cMmAWdZ3NT1b7NsYCk0Esb0RA/SJPpN8TPz8tcqRDHz4sJpKs7D6u7VkP5ktIsmTYH';

const bytes = Uint8Array.from(Buffer.from(V1_TRANSACTION, 'base64'));

describe('getTransactionDataFromUserSuppliedBytes with version 1', () => {
    it('splits a transaction into its message and its signatures', () => {
        const { message, rawMessage, signatures } = getTransactionDataFromUserSuppliedBytes(bytes);

        expect(message.version).toBe(1);
        expect(signatures).toHaveLength(message.header.numRequiredSignatures);
        // The signature is valid only for the exact message bytes.
        expect(
            nacl.sign.detached.verify(
                rawMessage,
                base58.decode(signatures?.[0] ?? ''),
                message.staticAccountKeys[0].toBytes()
            )
        ).toBe(true);
    });

    it('reads a message that has no signatures', () => {
        const { rawMessage } = getTransactionDataFromUserSuppliedBytes(bytes);
        const result = getTransactionDataFromUserSuppliedBytes(rawMessage);

        expect(result.message.version).toBe(1);
        expect(result.signatures).toBeUndefined();
        expect(result.rawMessage).toEqual(rawMessage);
    });

    it('rejects a transaction that is cut short', () => {
        expect(() => getTransactionDataFromUserSuppliedBytes(bytes.slice(0, 60))).toThrow();
    });
});
