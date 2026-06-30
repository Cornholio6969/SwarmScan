import ipaddr from "ipaddr.js";

export function assertCidr(cidr: string) {
  try {
    ipaddr.parseCIDR(cidr);
  } catch {
    throw new Error(`Invalid CIDR: ${cidr}`);
  }
}

export function assertPorts(ports: string) {
  const parts = ports.split(",").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) throw new Error("At least one port is required");

  for (const part of parts) {
    const range = part.split("-");
    if (range.length > 2) throw new Error(`Invalid port: ${part}`);
    const numbers = range.map((value) => Number(value));
    if (numbers.some((value) => !Number.isInteger(value) || value < 1 || value > 65535)) {
      throw new Error(`Invalid port: ${part}`);
    }
    if (numbers.length === 2 && numbers[0] > numbers[1]) throw new Error(`Invalid port range: ${part}`);
  }
}

export function assertRate(rate: number) {
  if (!Number.isInteger(rate) || rate <= 0) throw new Error("Rate must be a positive integer");
}
