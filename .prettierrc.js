// @ts-check

/** @type {import('prettier-plugin-no-comments').Config} */
const config = {
    printWidth: 120,
    tabWidth: 4,
    useTabs: false,
    singleQuote: true,
    trailingComma: 'none',
    htmlWhitespaceSensitivity: 'ignore',
    plugins: ['prettier-plugin-organize-imports', 'prettier-plugin-sh', 'prettier-plugin-no-comments'],
    noCommentsKeepPrefixes: ['WARNING:'],
    noCommentsKeepPatterns: ['^(eslint|stylelint)-(disable|enable)\\b'],
    overrides: [
        {
            files: ['*.yml'],
            options: {
                tabWidth: 2
            }
        },
        {
            files: ['.github/**/*.yml'],
            options: {
                noCommentsKeepPatterns: ['^v\\d+\\.\\d+\\.\\d+$']
            }
        },
        {
            files: ['*.ng.html'],
            options: {
                parser: 'angular'
            }
        }
    ]
};

module.exports = config;
