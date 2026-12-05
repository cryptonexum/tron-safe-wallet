import { TokenConfig } from '../../src/types/wallet';

export interface TokenAssetFile extends TokenConfig {
  isDefault?: boolean;
}

interface RequireContextLike {
  keys(): string[];
  <T = TokenAssetFile>(id: string): T;
}

function loadFromContext(ctx: RequireContextLike): TokenAssetFile[] {
  const items = ctx.keys().map((key) => ctx<TokenAssetFile>(key));
  // Keep native TRX first, then sort alphabetically by symbol for deterministic order
  return items.sort((a, b) => {
    if (a.isNative && !b.isNative) return -1;
    if (!a.isNative && b.isNative) return 1;
    return a.symbol.localeCompare(b.symbol);
  });
}

const hasMetroContext = typeof require !== 'undefined' && typeof require.context === 'function';

export const MAINNET_TOKEN_ASSETS: TokenAssetFile[] = hasMetroContext
  ? loadFromContext(require.context!('./mainnet', false, /\.json$/))
  : [];

export const SHASTA_TOKEN_ASSETS: TokenAssetFile[] = hasMetroContext
  ? loadFromContext(require.context!('./shasta', false, /\.json$/))
  : [];

export const NILE_TOKEN_ASSETS: TokenAssetFile[] = hasMetroContext
  ? loadFromContext(require.context!('./nile', false, /\.json$/))
  : [];
