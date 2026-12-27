/** For comparing names: "Lucky Me! Pancit Canton" and "lucky me pancit canton" are the same. "Letchon" is a common spelling of lechon. */
export const plainName = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replaceAll('letchon', 'lechon');

/** Every name a listed food goes by: "Diet cola (Coke Zero, zero sugar)" is also "diet cola" and "coke zero". */
export const aliases = (name) => [name, ...name.split(/[(),/]/)].map(plainName).filter(Boolean);
