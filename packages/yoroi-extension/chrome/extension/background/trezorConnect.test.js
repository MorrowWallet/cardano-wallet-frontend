// @flow

import TrezorConnect from 'trezor-connect-flow';
import { handleTrezorConnectMessage } from './trezorConnect';
import { TREZOR_CONNECT_REQUEST_TYPE } from '../../../app/stores/lib/TrezorWrapper';

describe('handleTrezorConnectMessage', () => {
  const extensionId = 'test-extension-id';
  const sender = {
    id: extensionId,
    url: `chrome-extension://${extensionId}/main_window.html`,
  };

  beforeEach(() => {
    global.chrome = {
      runtime: {
        id: extensionId,
        getURL: () => `chrome-extension://${extensionId}/`,
      },
    };
  });

  afterEach(() => {
    delete global.chrome;
    jest.restoreAllMocks();
  });

  it('initializes Trezor Connect in the service worker and dispatches an allowed method', async () => {
    const response = { success: true, payload: { address: 'addr1test' } };
    const init = jest.spyOn(TrezorConnect, 'init').mockResolvedValue(undefined);
    const getAddress = jest.spyOn(TrezorConnect, 'cardanoGetAddress').mockResolvedValue(response);
    const dispose = jest.spyOn(TrezorConnect, 'dispose').mockResolvedValue(undefined);
    const params = { addressParameters: { addressType: 0 } };

    await expect(
      handleTrezorConnectMessage({ type: TREZOR_CONNECT_REQUEST_TYPE, method: 'cardanoGetAddress', params }, sender)
    ).resolves.toBe(response);

    expect(init).toHaveBeenCalledWith({ manifest: expect.objectContaining({ appName: expect.any(String) }) });
    expect(getAddress).toHaveBeenCalledWith(params);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('dispatches feature requests through the service worker', async () => {
    const response = { success: true, payload: { capabilities: [] } };
    const init = jest.spyOn(TrezorConnect, 'init').mockResolvedValue(undefined);
    const getFeatures = jest.spyOn(TrezorConnect, 'getFeatures').mockResolvedValue(response);
    jest.spyOn(TrezorConnect, 'dispose').mockResolvedValue(undefined);

    await expect(
      handleTrezorConnectMessage({ type: TREZOR_CONNECT_REQUEST_TYPE, method: 'getFeatures', params: {} }, sender)
    ).resolves.toBe(response);

    expect(init).toHaveBeenCalledTimes(1);
    expect(getFeatures).toHaveBeenCalledTimes(1);
  });

  it('propagates a connector minimum-output failure and disposes Connect', async () => {
    const failure = {
      success: false,
      payload: { error: 'Output amount is below the minimum ADA requirement', code: 'Failure' },
    };
    jest.spyOn(TrezorConnect, 'init').mockResolvedValue(undefined);
    jest.spyOn(TrezorConnect, 'cardanoSignTransaction').mockResolvedValue(failure);
    const dispose = jest.spyOn(TrezorConnect, 'dispose').mockResolvedValue(undefined);

    await expect(
      handleTrezorConnectMessage(
        {
          type: TREZOR_CONNECT_REQUEST_TYPE,
          method: 'cardanoSignTransaction',
          params: { tx: 'fixture' },
        },
        sender
      )
    ).resolves.toBe(failure);

    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('does not dispose Connect until a concurrent request completes', async () => {
    let finishFirst = () => {};
    const firstRequest = new Promise(resolve => {
      finishFirst = resolve;
    });
    const events = [];
    jest.spyOn(TrezorConnect, 'init').mockImplementation(async () => events.push('init'));
    jest.spyOn(TrezorConnect, 'cardanoGetAddress').mockImplementationOnce(async () => {
      events.push('first-start');
      await firstRequest;
      events.push('first-end');
      return { success: true, payload: { address: 'addr1first' } };
    });
    jest.spyOn(TrezorConnect, 'getFeatures').mockImplementation(async () => {
      events.push('second');
      return { success: true, payload: {} };
    });
    jest.spyOn(TrezorConnect, 'dispose').mockImplementation(async () => events.push('dispose'));

    const first = handleTrezorConnectMessage(
      { type: TREZOR_CONNECT_REQUEST_TYPE, method: 'cardanoGetAddress', params: {} },
      sender
    );
    const second = handleTrezorConnectMessage(
      { type: TREZOR_CONNECT_REQUEST_TYPE, method: 'getFeatures', params: {} },
      sender
    );

    await Promise.resolve();
    await Promise.resolve();
    expect(events).toEqual(['init', 'first-start']);
    finishFirst();
    await Promise.all([first, second]);

    expect(events).toEqual(['init', 'first-start', 'first-end', 'dispose', 'init', 'second', 'dispose']);
  });

  it('rejects requests from outside the extension', async () => {
    const init = jest.spyOn(TrezorConnect, 'init');

    await expect(
      handleTrezorConnectMessage(
        { type: TREZOR_CONNECT_REQUEST_TYPE, method: 'cardanoGetAddress', params: {} },
        { ...sender, url: 'https://example.com/' }
      )
    ).resolves.toMatchObject({ success: false });

    expect(init).not.toHaveBeenCalled();
  });

  it('rejects unsupported methods before initializing Trezor Connect', async () => {
    const init = jest.spyOn(TrezorConnect, 'init');

    await expect(
      handleTrezorConnectMessage({ type: TREZOR_CONNECT_REQUEST_TYPE, method: 'dispose', params: {} }, sender)
    ).resolves.toMatchObject({ success: false });

    expect(init).not.toHaveBeenCalled();
  });
});
