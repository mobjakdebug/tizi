declare module '@noble/post-quantum/ml-kem.js' {
  export interface MlKemInstance {
    lengths: {
      seed?: number;
      publicKey: number;
      secretKey: number;
      cipherText: number;
      sharedSecret?: number;
      msgRand?: number;
    };
    keygen(seed?: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array };
    encapsulate(
      publicKey: Uint8Array,
      msg?: Uint8Array
    ): { cipherText: Uint8Array; sharedSecret: Uint8Array };
    decapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array;
    getPublicKey(secretKey: Uint8Array): Uint8Array;
  }

  export const ml_kem512: MlKemInstance;
  export const ml_kem768: MlKemInstance;
  export const ml_kem1024: MlKemInstance;
}

declare module '@noble/post-quantum/ml-dsa.js' {
  export interface MlDsaInstance {
    securityLevel: number;
    lengths: {
      seed?: number;
      publicKey: number;
      secretKey: number;
      signature: number;
    };
    keygen(seed?: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array };
    sign(msg: Uint8Array, secretKey: Uint8Array, opts?: { context?: Uint8Array }): Uint8Array;
    verify(
      sig: Uint8Array,
      msg: Uint8Array,
      publicKey: Uint8Array,
      opts?: { context?: Uint8Array }
    ): boolean;
    getPublicKey(secretKey: Uint8Array): Uint8Array;
  }

  export const ml_dsa44: MlDsaInstance;
  export const ml_dsa65: MlDsaInstance;
  export const ml_dsa87: MlDsaInstance;
}

declare module '@noble/post-quantum/hybrid.js' {
  export interface HybridKemInstance {
    lengths: {
      seed?: number;
      publicKey: number;
      secretKey: number;
      cipherText: number;
      sharedSecret?: number;
      msgRand?: number;
    };
    keygen(seed?: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array };
    encapsulate(
      publicKey: Uint8Array,
      msg?: Uint8Array
    ): { cipherText: Uint8Array; sharedSecret: Uint8Array };
    decapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array;
  }

  export const ml_kem768_x25519: HybridKemInstance;
  export const ml_kem768_p256: HybridKemInstance;
  export const ml_kem1024_p384: HybridKemInstance;
  export const QSF_ml_kem1024_p384: HybridKemInstance;
  export const KitchenSink_ml_kem768_x25519: HybridKemInstance;
}
