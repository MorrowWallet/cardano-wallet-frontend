import { defaultWaitTimeout, halfSecond } from '../helpers/timeConstants.js';
import BasePage from './basepage.js';

class TrezorConnect extends BasePage {
  // locators
  dontAskAgainCheckboxLocator = {
    locator: '.custom-checkbox',
    method: 'css',
  };
  analyticsToggleLocator = {
    locator: '[data-testid="@analytics/toggle-switch"]',
    method: 'css',
  };
  analyticsSwitchLocator = {
    locator: '[data-testid="@analytics/toggle-switch"] input[role="switch"]',
    method: 'css',
  };
  analyticsContinueButtonLocator = {
    locator: 'button[data-testid="@analytics/continue-button"]',
    method: 'css',
  };
  confirmUsingTrezorButtonLocator = {
    locator: 'button[data-testid="@connect-permissions-modal/confirm-button"], .confirm',
    method: 'css',
  };
  connectPermissionsConfirmButtonLocator = {
    locator: 'button[data-testid="@connect-permissions-modal/confirm-button"]',
    method: 'css',
  };
  connectTrezorButtonLocator = {
    locator: '//button[normalize-space(.)="Connect Trezor"]',
    method: 'xpath',
  };
  legacyExportTrezorButtonLocator = {
    locator: '.confirm',
    method: 'css',
  };
  findTrezorButtonLocator = {
    locator: 'button[data-testid="web-usb-button"]',
    method: 'css',
  };
  exportAccountsConfirmButtonLocator = {
    locator: 'button[data-testid="@connect-address-confirmation/confirm-button"]',
    method: 'css',
  };
  exportedAccountVerifyButtonLocator = {
    locator: 'button[data-testid^="@connect-address-confirmation/verify-button/"]',
    method: 'css',
  };
  exportedAccountVerifiedBadgeLocator = {
    locator: '[data-testid^="@connect-address-confirmation/verified-badge/"]',
    method: 'css',
  };
  exportedAccountVerificationErrorLocator = {
    locator: '[data-testid^="@connect-address-confirmation/error-badge/"]',
    method: 'css',
  };
  exportAddressTitleTextLocator = {
    locator: '#container > div > div:nth-child(1) > h3',
    method: 'css',
  };
  exportAddressButtonLocator = {
    locator: 'button.confirm[data-testid="@export-address/confirm-button"]',
    method: 'css',
  };
  // functions
  async tickCheckbox() {
    this.logger.info(`TrezorConnect::tickCheckbox is called`);
    const consentScreenLoaded = await this.customWaiter(
      async () => {
        const analyticsToggles = await this.findElements(this.analyticsToggleLocator);
        if (analyticsToggles.length > 0) return true;
        const legacyCheckboxes = await this.findElements(this.dontAskAgainCheckboxLocator);
        return legacyCheckboxes.length === 4;
      },
      defaultWaitTimeout,
      halfSecond
    );
    if (!consentScreenLoaded) {
      this.logger.error(`TrezorConnect::tickCheckbox A consent screen is not found`);
      throw new Error('A consent screen is not found');
    }

    // Trezor Connect v10 shows an analytics-consent screen before the wallet
    // connection flow. Keep telemetry disabled in CI, then continue to the
    // existing connection-permission screen.
    const analyticsToggles = await this.findElements(this.analyticsToggleLocator);
    if (analyticsToggles.length > 0) {
      const analyticsSwitch = await this.findElement(this.analyticsSwitchLocator);
      const isAnalyticsEnabled = (await analyticsSwitch.getAttribute('aria-checked')) === 'true';
      if (isAnalyticsEnabled) {
        await this.clickElementByScript(analyticsToggles[0]);
      }
      await this.clickByScript(this.analyticsContinueButtonLocator);
      return;
    }

    const allCheckboxes = await this.findElements(this.dontAskAgainCheckboxLocator);
    // this conditions was found empirically
    await this.clickElementByScript(allCheckboxes[0]);
  }
  async allowConnection() {
    this.logger.info(`TrezorConnect::allowConnection is called`);
    await this.waitForElement(this.confirmUsingTrezorButtonLocator);
    // Suite's permission grant requires a trusted user gesture in Chrome.
    await this.click(this.confirmUsingTrezorButtonLocator);
  }
  async allowPubKeysExport() {
    this.logger.info(`TrezorConnect::allowPubKeysExport is called`);
    const exportPromptLoaded = await this.customWaiter(
      async () => {
        const connectTrezorButtons = await this.findElements(this.connectTrezorButtonLocator);
        const legacyExportButtons = await this.findElements(this.legacyExportTrezorButtonLocator);
        const exportAccountsConfirmButtons = await this.findElements(this.exportAccountsConfirmButtonLocator);
        return connectTrezorButtons.length > 0 || legacyExportButtons.length > 0 || exportAccountsConfirmButtons.length > 0;
      },
      defaultWaitTimeout,
      halfSecond
    );
    if (!exportPromptLoaded) {
      throw new Error('Trezor export prompt is not found');
    }

    const exportAccountsConfirmButtons = await this.findElements(this.exportAccountsConfirmButtonLocator);
    if (exportAccountsConfirmButtons.length > 0) {
      await this.click(this.exportAccountsConfirmButtonLocator);
      await this.confirmConnectPermissions();
      return;
    }

    const connectTrezorButtons = await this.findElements(this.connectTrezorButtonLocator);
    if (connectTrezorButtons.length > 0) {
      await this.click(this.connectTrezorButtonLocator);
      await this.waitForElement(this.findTrezorButtonLocator);
      // Trezor Connect uses WebUSB from this button. A script-triggered click
      // does not grant the browser's transient user activation for requestDevice().
      await this.click(this.findTrezorButtonLocator);
      await this.waitForElement(this.exportAccountsConfirmButtonLocator);
      await this.click(this.exportAccountsConfirmButtonLocator);
      await this.confirmConnectPermissions();
      return;
    }

    await this.waitForElement(this.legacyExportTrezorButtonLocator);
    await this.clickByScript(this.legacyExportTrezorButtonLocator);
  }
  async confirmConnectPermissions() {
    await this.waitForElement(this.connectPermissionsConfirmButtonLocator);
    await this.click(this.connectPermissionsConfirmButtonLocator);
  }
  async allowAddressExport() {
    const addressPermissionButtons = await this.findElements(this.connectPermissionsConfirmButtonLocator);
    if (addressPermissionButtons.length === 0) {
      await this.allowPubKeysExport();
      const exportPageIsDisplayed = await this.exportAddressPageIsDisplayed();
      if (!exportPageIsDisplayed) {
        throw new Error('Trezor Export Address page is not displayed');
      }
      await this.confirmExportAddress();
      return false;
    }

    await this.click(this.connectPermissionsConfirmButtonLocator);
    await this.waitForElement(this.exportAccountsConfirmButtonLocator);
    await this.click(this.exportAccountsConfirmButtonLocator);
    await this.waitForElement(this.exportedAccountVerifyButtonLocator);

    return true;
  }
  async waitForAddressVerification() {
    const finished = await this.customWaiter(
      async () => {
        const verified = await this.findElements(this.exportedAccountVerifiedBadgeLocator);
        const failed = await this.findElements(this.exportedAccountVerificationErrorLocator);
        return verified.length > 0 || failed.length > 0;
      },
      defaultWaitTimeout,
      halfSecond
    );
    if (!finished) throw new Error('Trezor address verification did not finish');

    const failed = await this.findElements(this.exportedAccountVerificationErrorLocator);
    if (failed.length > 0) throw new Error('Trezor Connect reported address verification failed');
  }
  async exportAddressPageIsDisplayed() {
    this.logger.info(`TrezorConnect::exportAddressPageIsDisplayed is called`);
    return await this.customWaitIsPresented(this.exportAddressTitleTextLocator);
  }
  async confirmExportAddress() {
    this.logger.info(`TrezorConnect::exportAddressPageIsDisplayed is called`);
    await this.clickByScript(this.exportAddressButtonLocator);
  }
}

export default TrezorConnect;
