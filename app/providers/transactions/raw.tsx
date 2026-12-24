'use client';

import * as Cache from '@providers/cache';
import { ActionType, FetchStatus } from '@providers/cache';
import { useCluster } from '@providers/cluster';
import { Connection, DecompileArgs, TransactionMessage, TransactionSignature, VersionedMessage } from '@solana/web3.js';
import { Cluster } from '@utils/cluster';
import { splitV1Transaction } from '@utils/transaction-v1';
import React from 'react';

export interface Details {
    raw?: {
        transaction: TransactionMessage;
        message: VersionedMessage;
        rawMessage: Uint8Array;
        signatures: string[];
    } | null;
}

type State = Cache.State<Details>;
type Dispatch = Cache.Dispatch<Details>;

export const StateContext = React.createContext<State | undefined>(undefined);
export const DispatchContext = React.createContext<Dispatch | undefined>(undefined);

type DetailsProviderProps = { children: React.ReactNode };
export function RawDetailsProvider({ children }: DetailsProviderProps) {
    const { url } = useCluster();
    const [state, dispatch] = Cache.useReducer<Details>(url);

    React.useEffect(() => {
        dispatch({ type: ActionType.Clear, url });
    }, [dispatch, url]);

    return (
        <StateContext.Provider value={state}>
            <DispatchContext.Provider value={dispatch}>{children}</DispatchContext.Provider>
        </StateContext.Provider>
    );
}

export function useRawTransactionDetails(signature: TransactionSignature): Cache.CacheEntry<Details> | undefined {
    const context = React.useContext(StateContext);

    if (!context) {
        throw new Error(`useRawTransactionDetails must be used within a TransactionsProvider`);
    }

    return context.entries[signature];
}

// web3.js 1.x reads version 1 messages but cannot serialize them, so get the bytes from the RPC.
async function fetchV1MessageBytes(signature: TransactionSignature, url: string): Promise<Uint8Array> {
    const response = await fetch(url, {
        body: JSON.stringify({
            id: 1,
            jsonrpc: '2.0',
            method: 'getTransaction',
            params: [signature, { encoding: 'base64', maxSupportedTransactionVersion: 1 }],
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
    });
    const { error, result } = await response.json();
    if (!result) {
        throw new Error(error?.message ?? `No bytes for transaction ${signature}`);
    }
    return splitV1Transaction(Buffer.from(result.transaction[0], 'base64')).rawMessage;
}

async function fetchRawTransaction(dispatch: Dispatch, signature: TransactionSignature, cluster: Cluster, url: string) {
    let fetchStatus;
    try {
        const response = await new Connection(url).getTransaction(signature, {
            maxSupportedTransactionVersion: 1,
        });
        fetchStatus = FetchStatus.Fetched;

        let data: Details = { raw: null };
        if (response !== null) {
            const { message, signatures } = response.transaction;
            const accountKeysFromLookups = response.meta?.loadedAddresses;
            const decompileArgs: DecompileArgs | undefined = accountKeysFromLookups && { accountKeysFromLookups };
            data = {
                raw: {
                    message,
                    rawMessage: message.version === 1 ? await fetchV1MessageBytes(signature, url) : message.serialize(),
                    signatures,
                    transaction: TransactionMessage.decompile(message, decompileArgs),
                },
            };
        }

        dispatch({
            data,
            key: signature,
            status: fetchStatus,
            type: ActionType.Update,
            url,
        });
    } catch (error) {
        if (cluster !== Cluster.Custom) {
            console.error(error, { url });
        }
    }
}

export function useFetchRawTransaction() {
    const dispatch = React.useContext(DispatchContext);
    if (!dispatch) {
        throw new Error(`useFetchRawTransaction must be used within a TransactionsProvider`);
    }

    const { cluster, url } = useCluster();
    return React.useCallback(
        (signature: TransactionSignature) => {
            url && fetchRawTransaction(dispatch, signature, cluster, url);
        },
        [dispatch, cluster, url]
    );
}
