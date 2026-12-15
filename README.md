# Morrow Wallet - Cardano wallet

Visit [morrowwallet.com](https://morrowwallet.com) for the Morrow Wallet website.

### Download

| Chrome | Edge |
|----|----|
| [<img src="https://img.icons8.com/fluency/96/chrome.png" width="60">](https://chrome.google.com/webstore/detail/yoroi/ffnbelfdoeiohenkjibnmadjiehjhajb) | [<img src="https://img.icons8.com/color/64/ms-edge-new.png" width="60">](https://microsoftedge.microsoft.com/addons/detail/yoroi/akoiaibnepcedcplijmiamnaigbepmcb) |

Looking for Morrow Wallet Mobile? See [cardano-wallet-mobile](https://github.com/MorrowWallet/cardano-wallet-mobile).

## Contributing

Check out our [documents](docs/specs/meta) on the governance of this project.

## First-time setup

This is a multi-project GitHub repository. You can find the different projects in the [packages](packages/) folder.

Although each project has its own setup steps, there are also setup steps for this repository as a whole.

**If you have `nvm`**, just run

```
nvm use
```

**If you don't have `nvm`** you can download `node` manually from [here](https://nodejs.org) but you need to be careful the version matches the one specified in our `.nvmrc` file.

The supported npm version is declared in the root `package.json` `packageManager` field. Use Corepack or the matching npm release before installing dependencies so local installs match CI.

Next, install project-independent dependencies with
```
npm install
```

## LICENSE

[MIT](LICENSE)
