import { FhirClientError } from "./fhir.errors.ts";
import type { FhirBundle, FhirResource } from "./fhir.types.ts";

export class FhirClient {
  constructor(
    private readonly baseUrl: string,
    private readonly internalToken?: string,
  ) {}

  private headers(): HeadersInit {
    return {
      "Content-Type": "application/fhir+json",
      Accept: "application/fhir+json",
      ...(this.internalToken
        ? { Authorization: `Bearer ${this.internalToken}` }
        : {}),
    };
  }

  async create<T extends FhirResource>(
    resourceType: string,
    resource: T,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}/${resourceType}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(resource),
    });

    return this.handleResponse<T>(response, `create ${resourceType}`);
  }

  async read<T extends FhirResource>(
    resourceType: string,
    id: string,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}/${resourceType}/${id}`, {
      method: "GET",
      headers: this.headers(),
    });

    return this.handleResponse<T>(response, `read ${resourceType}/${id}`);
  }

  async update<T extends FhirResource>(
    resourceType: string,
    id: string,
    resource: T,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}/${resourceType}/${id}`, {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify({ ...resource, id }),
    });

    return this.handleResponse<T>(response, `update ${resourceType}/${id}`);
  }

  async search<T extends FhirResource>(
    resourceType: string,
    params: Record<string, string>,
  ): Promise<FhirBundle<T>> {
    const url = new URL(`${this.baseUrl}/${resourceType}`);

    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: this.headers(),
    });

    return this.handleResponse<FhirBundle<T>>(
      response,
      `search ${resourceType}`,
    );
  }

  async delete(resourceType: string, id: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${resourceType}/${id}`, {
      method: "DELETE",
      headers: this.headers(),
    });

    if (!response.ok && response.status !== 204) {
      const body = await response.text();
      throw new FhirClientError(
        `FHIR delete ${resourceType}/${id} failed with status ${response.status}`,
        response.status,
        body ? JSON.parse(body) : null,
      );
    }
  }

  private async handleResponse<T>(
    response: Response,
    operation: string,
  ): Promise<T> {
    const body = await response.text();
    const parsed = body ? JSON.parse(body) : null;

    if (!response.ok) {
      throw new FhirClientError(
        `FHIR ${operation} failed with status ${response.status}`,
        response.status,
        parsed,
      );
    }

    return parsed as T;
  }
}
