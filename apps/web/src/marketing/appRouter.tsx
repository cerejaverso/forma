import { createBrowserRouter } from 'react-router'
import {
  AdminRoute,
  AppLayout,
  BrandCreateRoute,
  BrandHubRoute,
  BrandResearchRoute,
  BrandSettingsRoute,
  BrandsRoute,
  CampaignCreateRoute,
  CampaignDetailRoute,
  CampaignsRoute,
  DashboardRoute,
  IndexRedirect,
  LibraryRoute,
  LoginRoute,
  MetaOAuthCallbackRoute,
  NotFoundRoute,
  RegisterRoute,
  RequireAuth,
  RootLayout,
  StudioRoute,
} from '../MarketingRoot'
import { attachRouter } from './routes'

export const router = createBrowserRouter([
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: IndexRedirect },
      { path: 'login', Component: LoginRoute },
      { path: 'register', Component: RegisterRoute },
      {
        Component: RequireAuth,
        children: [
          {
            path: 'app',
            children: [
              { path: 'studio', Component: StudioRoute },
              {
                Component: AppLayout,
                children: [
                  { index: true, Component: DashboardRoute },
                  { path: 'brands/new', Component: BrandCreateRoute },
                  { path: 'brands/:brandId/research', Component: BrandResearchRoute },
                  { path: 'brands/:brandId/edit/:tab?', Component: BrandSettingsRoute },
                  { path: 'brands/:brandId', Component: BrandHubRoute },
                  { path: 'brands', Component: BrandsRoute },
                  { path: 'library', Component: LibraryRoute },
                  { path: 'campaigns/new', Component: CampaignCreateRoute },
                  { path: 'campaigns/:campaignId', Component: CampaignDetailRoute },
                  { path: 'campaigns', Component: CampaignsRoute },
                  { path: 'meta/oauth/callback', Component: MetaOAuthCallbackRoute },
                  { path: '*', Component: NotFoundRoute },
                ],
              },
            ],
          },
          {
            Component: AppLayout,
            children: [
              { path: 'admin', Component: AdminRoute },
              { path: '*', Component: NotFoundRoute },
            ],
          },
        ],
      },
    ],
  },
])

attachRouter(router)
