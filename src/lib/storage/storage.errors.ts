export class StorageConfigurationError extends Error {
  constructor(message = 'Backblaze storage is not configured on the server.') {
    super(message);
    this.name = 'StorageConfigurationError';
  }
}

export class StorageAuthorizationError extends Error {
  constructor(message = 'This storage operation is not authorized.') {
    super(message);
    this.name = 'StorageAuthorizationError';
  }
}
