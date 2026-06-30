import ipaddr from "ipaddr.js";

function ipv4ToNumber(ip: string) {
  return ipaddr.IPv4.parse(ip).octets.reduce((acc, octet) => (acc << 8) + octet, 0) >>> 0;
}

function numberToIpv4(value: number) {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
}

export function splitCidr(cidr: string, targetPrefix: number) {
  const [addr, prefix] = ipaddr.parseCIDR(cidr);
  if (addr.kind() !== "ipv4") throw new Error("Only IPv4 CIDRs are supported in this MVP");
  if (targetPrefix < prefix) throw new Error(`Chunk size /${targetPrefix} is larger than ${cidr}`);
  if (targetPrefix === prefix) return [cidr];

  const base = ipv4ToNumber(addr.toString());
  const childCount = 2 ** (targetPrefix - prefix);
  const blockSize = 2 ** (32 - targetPrefix);
  const chunks: string[] = [];

  for (let i = 0; i < childCount; i += 1) {
    chunks.push(`${numberToIpv4(base + i * blockSize)}/${targetPrefix}`);
  }

  return chunks;
}
