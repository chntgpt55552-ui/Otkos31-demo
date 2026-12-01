module.exports={
 testDir:'.',
 testMatch:'smoke.spec.cjs',
 use:{launchOptions:{executablePath:process.env.CHROMIUM_PATH}},
};
