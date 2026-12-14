import { expect } from 'chai';
import { customAfterEach } from '../../utils/customHooks.js';
import { getTestLogger } from '../../utils/utils.js';
import { TrezorEmulatorController } from '../../helpers/trezorEmulatorController.js';
import {
  convertExportResponse,
  getStakeBeck32KeyFromKeyHash,
  logTrezorWalletCreationError,
  runAndPrepareTrezor,
  TrezorModels,
} from '../../helpers/trezorHelper.js';
import { WindowManager, extensionTabName, trezorConnectTabName } from '../../helpers/windowManager.js';
import { testWalletTrezor } from '../../utils/testWallets.js';
import AddNewWallet from '../../pages/addNewWallet.page.js';
import TrezorConnect from '../../pages/trezorConnect.page.js';
import TransactionsSubTab from '../../pages/wallet/walletTab/walletTransactions.page.js';
import ReceiveSubTab from '../../pages/wallet/walletTab/receiveSubTab.page.js';
import { oneMinute } from '../../helpers/timeConstants.js';
import driversPoolsManager from '../../utils/driversPool.js';
import { WebDriver } from 'selenium-webdriver';
import { Logger } from 'simple-node-logger';
import { preloadBrowserStorage } from '../../helpers/restoreWalletHelper.js';

for (const model in TrezorModels) {
  const modelName = TrezorModels[model];

  describe(`Verify address on Trezor ${model}`, function () {
    this.timeout(2 * oneMinute);
    /** @type {WebDriver} */
    let webdriver = null;
    /** @type {Logger} */
    let logger = null;
    /** @type {TrezorEmulatorController} */
    let trezorController = null;
    /** @type {WindowManager} */
    let windowManager = null;
    /** @type {AddNewWallet} */
    let addNewWalletPage = null;
    /** @type {TrezorConnect} */
    let trezorPage = null;
    /** @type {TransactionsSubTab} */
    let transactionsPage = null;
    /** @type {ReceiveSubTab} */
    let receivePage = null;

    before(async function () {
      webdriver = await driversPoolsManager.getDriverFromPool();
      logger = getTestLogger(this.test.parent.title);
      const trezorLogger = getTestLogger('trezor', this.test.parent.title);
      trezorController = new TrezorEmulatorController(trezorLogger);
      const wmLogger = getTestLogger('windowManager', this.test.parent.title);
      windowManager = new WindowManager(webdriver, wmLogger);
      await windowManager.init();
      await preloadBrowserStorage(webdriver, logger, null, true, {
        'test-CURRENT_NETWORK_ID': '0',
      });
      addNewWalletPage = new AddNewWallet(webdriver, logger);
      trezorPage = new TrezorConnect(webdriver, logger);
      transactionsPage = new TransactionsSubTab(webdriver, logger);
      receivePage = new ReceiveSubTab(webdriver, logger);
    });

    it('Trezor initialization', async function () {
      await runAndPrepareTrezor(trezorController, testWalletTrezor.mnemonic, modelName);
    });

    it('Selecting Connect HW wallet', async function () {
      await addNewWalletPage.selectConnectHW();
      await addNewWalletPage.selectTrezorHW();
      await addNewWalletPage.confirmChecking();
      await addNewWalletPage.connectHardwareWallet();
    });

    it('Approve connection', async function () {
      await windowManager.findNewWindowAndSwitchTo(trezorConnectTabName);
      await trezorPage.tickCheckbox();
      await trezorPage.allowConnection();
      await trezorPage.allowPubKeysExport();
      await windowManager.waitForClosingAndSwitchTo(trezorConnectTabName, extensionTabName);
    });

    it('Enter wallet details', async function () {
      await addNewWalletPage.enterHWWalletName(testWalletTrezor.name);
      await addNewWalletPage.saveHWInfo();
    });

    it('Wait the wallet is loaded', async function () {
      await transactionsPage.waitPrepareWalletBannerIsClosed();
      const txPageIsDisplayed = await transactionsPage.isDisplayed();
      expect(txPageIsDisplayed, 'The transactions page is not displayed').to.be.true;
    });

    it('Go to the Receive tab', async function () {
      await transactionsPage.goToReceiveSubMenu();
      await receivePage.selectBaseExtAllAddrs();
      const extAddrsAmount = await receivePage.getAmountOfAddresses();
      expect(extAddrsAmount, 'A wrong amount of external addresses').to.be.at.least(1);
    });

    it('Verify address', async function () {
      const verifyAddressModal = await receivePage.callVerifyAddress(0);
      const verifyModalIsDisplayed = await verifyAddressModal.isDisplayed();
      expect(verifyModalIsDisplayed, 'The Verify Address modal is not displayed').to.be.true;
      // save address from verify address modal
      const verifyModalInfo = await verifyAddressModal.getVerifyAddressInfo();
      const logStartIndex = await webdriver.executeAsyncScript(done => {
        chrome.storage.local.get('yoroi-logs-main', result => {
          const logs = result['yoroi-logs-main'] || [];
          done(logs.length);
        });
      });
      await webdriver.manage().setTimeouts({ script: 10000 });
      // call verification on HW
      await verifyAddressModal.clickVerifyOnHWW();
      let trezorScreensContent;
      let verificationFlowError;
      let verificationError;
      try {
        await windowManager.findNewWindowAndSwitchTo(trezorConnectTabName);
        const addressVerificationStarted = await trezorPage.allowAddressExport();
        trezorScreensContent = await trezorController.fullConfirmAndGetContent();
        if (addressVerificationStarted) {
          // Trezor Connect v10 leaves the completed account-export popup open.
          await windowManager.switchTo(extensionTabName);
        } else {
          await windowManager.waitForClosingAndSwitchTo(trezorConnectTabName, extensionTabName);
        }
      } catch (error) {
        verificationFlowError = error;
      } finally {
        try {
          await windowManager.switchTo(extensionTabName);
          verificationError = await webdriver.executeAsyncScript(
            startIndex => done => {
              chrome.storage.local.get('yoroi-logs-main', result => {
                const logs = result['yoroi-logs-main'] || [];
                const entry = logs
                  .slice(startIndex)
                  .reverse()
                  .find(
                    log =>
                      typeof log.message === 'string' && log.message.includes('HWVerifyAddressStore::trezorVerifyAddress::error:')
                  );
                done(entry?.message ?? null);
              });
            },
            logStartIndex
          );
          if (verificationError) {
            logger.error(`Trezor address verification diagnostic: ${verificationError}`);
          }
        } catch (diagnosticError) {
          logger.warn(`Unable to collect Trezor address verification diagnostic: ${diagnosticError}`);
        }
      }
      if (verificationFlowError) throw verificationFlowError;
      expect(verificationError, 'Trezor address verification failed').to.equal(null);

      const trezorContentCleaned = convertExportResponse(trezorScreensContent);
      const convertedStakeKeyAddress = getStakeBeck32KeyFromKeyHash(verifyModalInfo.stakingKeyHash);
      expect(trezorContentCleaned.addressFull, 'Receive address is different').to.equal(verifyModalInfo.addressFull);
      expect(trezorContentCleaned.derivationPath, 'Derivation path is different').to.equal(verifyModalInfo.derivationPath);
      expect(trezorContentCleaned.stakingKeyHash, 'Stakey key is different').to.equal(convertedStakeKeyAddress);
    });

    afterEach(async function () {
      if (this.currentTest.isFailed() && this.currentTest.title === 'Wait the wallet is loaded') {
        await logTrezorWalletCreationError(webdriver, logger);
      }
      await customAfterEach(this, webdriver, logger);
    });

    after(async function () {
      try {
        if (transactionsPage) await transactionsPage.closeBrowser();
      } finally {
        if (trezorController) {
          try {
            await trezorController.bridgeStop();
          } catch (error) {
            logger?.warn(`Unable to stop the Trezor bridge during cleanup: ${error}`);
          }
          try {
            await trezorController.emulatorStop();
          } catch (error) {
            logger?.warn(`Unable to stop the Trezor emulator during cleanup: ${error}`);
          } finally {
            trezorController.closeWsConnection();
          }
        }
      }
    });
  });
}
