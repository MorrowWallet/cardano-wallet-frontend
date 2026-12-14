// @flow

import TrezorConnect from 'trezor-connect-flow';
import { getTrezorManifest, TREZOR_CONNECT_REQUEST_TYPE } from '../../../app/stores/lib/TrezorWrapper';

declare var chrome: any;

/* eslint-disable no-restricted-properties */

const supportedMethods = new Set([
  'getFeatures',
  'cardanoGetPublicKey',
  'cardanoGetAddress',
  'cardanoSignMessage',
  'cardanoSignTransaction',
]);

const callTrezorMethod = (method: string, params: any): Promise<any> => {
  switch (method) {
    case 'getFeatures':
      return TrezorConnect.getFeatures();
    case 'cardanoGetPublicKey':
      return TrezorConnect.cardanoGetPublicKey(params);
    case 'cardanoGetAddress':
      return TrezorConnect.cardanoGetAddress(params);
    case 'cardanoSignMessage':
      return TrezorConnect.cardanoSignMessage(params);
    case 'cardanoSignTransaction':
      return TrezorConnect.cardanoSignTransaction(params);
    default:
      return Promise.reject(new Error('Unsupported Trezor Connect method'));
  }
};

const failedResponse = error => ({
  success: false,
  payload: {
    error: error instanceof Error ? error.message : 'Trezor Connect request failed',
    code: 'TrezorConnectRequestError',
  },
});

// TrezorConnect is a shared singleton. Keep init, the request, and dispose in one
// critical section so a second message cannot dispose Connect while the first
// request is still using it.
let requestQueue = Promise.resolve();

const runTrezorRequest = async (method: string, params: any): Promise<any> => {
  const request = requestQueue.then(async () => {
    await TrezorConnect.init({ manifest: getTrezorManifest() });
    try {
      return await callTrezorMethod(method, params);
    } finally {
      await TrezorConnect.dispose();
    }
  });

  requestQueue = request.then(
    () => undefined,
    () => undefined
  );
  return request;
};

export async function handleTrezorConnectMessage(message: any, sender: any): Promise<Object> {
  const extensionRoot = chrome.runtime.getURL('');
  if (sender.id !== chrome.runtime.id || typeof sender.url !== 'string' || !sender.url.startsWith(extensionRoot)) {
    return failedResponse(new Error('Trezor Connect requests must come from a Yoroi extension page'));
  }

  if (
    message.type !== TREZOR_CONNECT_REQUEST_TYPE ||
    typeof message.method !== 'string' ||
    !supportedMethods.has(message.method) ||
    message.params === null ||
    typeof message.params !== 'object' ||
    Array.isArray(message.params)
  ) {
    return failedResponse(new Error('Invalid Trezor Connect request'));
  }

  try {
    return await runTrezorRequest(message.method, message.params);
  } catch (error) {
    return failedResponse(error);
  }
}
