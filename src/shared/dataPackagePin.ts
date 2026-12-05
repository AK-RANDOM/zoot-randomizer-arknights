/** Reviewed build selection. Builds never resolve a channel or live game tables. */
export const DATA_PACKAGE_PIN = {
  packageId: 'sha256:e792083ee155ad817b3bc64503f47c1a1afd0b380fbb5f2cd4accdf03fefe797',
  artifactSha256: '3c691dd54c47fc296f24ec7a88e83fdcc73754f39ad078afbc06638e269af8df',
  artifactBytes: 2051491,
  snapshotSha256: 'a4e282844fe1155065d15ab1d071a4213c1d4b449224fda7ca8e9ae9575f084c',
  baseUrl:
    'https://raw.githubusercontent.com/AK-RANDOM/zoot-randomizer-arknights/refs/heads/codex/data-packages/',
  updateChannel: 'production' as const,
}
