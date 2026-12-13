terraform {
  required_version = ">= 1.9"

  # State holds the tunnel credential. Keep it outside the checkout:
  #   terraform init -backend-config="path=$HOME/.config/forms-production/terraform.tfstate"
  backend "local" {}

  required_providers {
    hcloud = {
      source  = "hetznercloud/hcloud"
      version = "~> 1.71"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }
}

# Reads HCLOUD_TOKEN from the environment.
provider "hcloud" {}

# Reads CLOUDFLARE_API_TOKEN from the environment.
provider "cloudflare" {}
