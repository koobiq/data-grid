const eslint = 'eslint --max-warnings=0 --no-warn-ignored --fix';
const stylelint = 'stylelint --max-warnings=0 --fix';

module.exports = {
    '*': 'prettier --write --ignore-unknown',
    '*.{css,scss}': stylelint,
    '*.{js,cjs,html}': eslint,
    '*.ts': [eslint, stylelint]
};
