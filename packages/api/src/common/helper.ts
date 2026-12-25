import { StringAssetType, AssetType } from "./constants";

export function makeid(length: number): string {
    var result = '';
    var characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() * charactersLength));
    }
    return result;
}

export function stringAssetTypeToAssetType(
    assetType?: StringAssetType
): AssetType {
    if (StringAssetType.NATIVE === assetType?.valueOf()) {
        return AssetType.NATIVE;
    }
    if (StringAssetType.ERC20 === assetType?.valueOf()) {
        return AssetType.ERC20;
    }
    if (StringAssetType.ERC721 === assetType?.valueOf()) {
        return AssetType.ERC721;
    }
    if (StringAssetType.ERC1155 === assetType?.valueOf()) {
        return AssetType.ERC1155;
    }
    return AssetType.NONE;
}