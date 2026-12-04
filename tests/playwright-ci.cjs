module.exports={
 testDir:'.',
 testMatch:['smoke.spec.cjs','multi-ai-ui.spec.cjs','mobile-ux.spec.cjs'],
 use:{launchOptions:{executablePath:process.env.CHROMIUM_PATH}},
};
