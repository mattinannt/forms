variable "name" {
  description = "Server name"
  type        = string
  default     = "forms-production-01"
}

variable "server_type" {
  description = "Hetzner server type: 2 vCPU, 4 GB RAM, 40 GB disk, x86"
  type        = string
  default     = "cx23"
}

variable "location" {
  description = "Hetzner location"
  type        = string
  default     = "fsn1"
}

variable "image" {
  description = "Operating system image"
  type        = string
  default     = "debian-13"
}

variable "admin_user" {
  description = "Non-root administrative user created on the server"
  type        = string
  default     = "ops"
}

variable "admin_ssh_public_key" {
  description = "SSH public key for the administrative user"
  type        = string
}

variable "admin_cidrs" {
  description = "Source networks allowed to reach SSH. The provision script sets the operator's current address."
  type        = list(string)
}

variable "cloudflare_account_id" {
  description = "Cloudflare account that owns the zone"
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Cloudflare zone of the public hostname"
  type        = string
}

variable "hostname" {
  description = "Public hostname, for example forms.example.com"
  type        = string
}
