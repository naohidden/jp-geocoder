export type {
  Accuracy,
  AddressComponents,
  AddressSystem,
  Candidate,
  Fetcher,
  Geocoder,
  GeocoderOptions,
  GeocodeResult,
  MatchLevel,
  DesignatedCityMode,
  Municipality,
  MunicipalityOptions,
  MunicipalitiesResult,
  Prefecture,
  PrefecturesResult,
  Station,
  Line,
  NearbyStation,
  StationQuery,
  NearestStationsOptions,
  StationsResult,
  NearbyStationsResult,
  LinesResult,
  PostalAddress,
  PostalCodeResult,
} from "./types.js";

export type { CityLevel, CityRecord, CitiesFile } from "./core/cities.js";

export {
  createGeocoder,
  ATTRIBUTION,
  CITY_ATTRIBUTION,
  RAIL_ATTRIBUTION,
  POSTAL_ATTRIBUTION,
  DEFAULT_BASE_URL,
} from "./geocode.js";
export { createHttpFetcher } from "./fetcher/httpFetcher.js";

// 正規化まわりは索引ビルドや利用側の前処理でも使うため公開する
export { toKey, normalizeBanchi } from "./core/normalize.js";
export { toKanaKey, toKanaLooseKey } from "./core/kana.js";
export { expandAliases } from "./core/aliases.js";

// 郵便番号の表記ゆれを揃える（fetch なし）
export { normalizePostalCode } from "./core/postal.js";

// 都道府県の解決（コード・名称どちらからでも引ける）
export { resolvePref, PREFECTURES } from "./core/pref.js";

// 2点間の距離（最寄り駅の距離計算に使っているもの）
export { distanceMeters } from "./core/rail.js";
