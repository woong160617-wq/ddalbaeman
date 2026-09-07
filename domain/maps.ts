// AMap URI reference: https://lbs.amap.com/api/uri-api/guide/search/search
export function mapLink(address: string, timezone = 'Asia/Seoul') {
  const query = encodeURIComponent(address);
  return timezone === 'Asia/Shanghai'
    ? `https://uri.amap.com/search?keyword=${query}&view=map&src=ddalbae&callnative=0`
    : `https://www.google.com/maps/search/?api=1&query=${query}`;
}
