import React, { useEffect, useMemo, useState } from 'react';
import cx from 'classnames';
import {
  Button,
  IconGroup,
  IconPlus,
  IconUser,
  Koros,
  Notification,
  SearchInput,
  Tabs,
  TabList,
  Tab,
  TabPanel,
  useOidcClient,
  ButtonVariant,
} from 'hds-react';
import { useTranslation } from 'react-i18next';

import Container from '../../components/common/container/Container';
import ProjectCard from '../../components/project/ProjectCard';
import Spinner from '../../components/common/spinner/Spinner';
import StatusText from '../../components/common/statusText/StatusText';
import useLocalStorage from '../../utils/useLocalStorage';
import { filterProjectsByEstateAgent } from '../../utils/filterProjectsByEstateAgent';
import { useAllProjects } from '../../redux/services/useAllProjects';
import { Project } from '../../types';
import { StateOfSale } from '../../enums';
import { usePageTitle } from '../../utils/usePageTitle';

import styles from './ProjectList.module.scss';

const T_PATH = 'pages.project.ProjectList';
const BACKGROUND_LOAD_DELAY_MS = 300;

type LoadState = {
  hasMore: boolean;
  isLoadingInitial: boolean;
  isLoadingMore: boolean;
  isError: boolean;
  loadMore: () => Promise<void>;
};

// Background loading: once the first page is shown, fetch the remaining pages one at a time, with a short
// pause between requests. Each completed page re-runs this effect, so there is never more than one
// request in flight.
const useBackgroundLoad = ({ hasMore, isLoadingInitial, isLoadingMore, isError, loadMore }: LoadState) => {
  useEffect(() => {
    if (!hasMore || isLoadingInitial || isLoadingMore || isError) return;

    const timer = window.setTimeout(() => void loadMore(), BACKGROUND_LOAD_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [hasMore, isLoadingInitial, isLoadingMore, isError, loadMore]);
};

const ProjectList = (): JSX.Element => {
  const { t } = useTranslation();
  const [showMyProjects, setShowMyProjects] = useLocalStorage({ defaultValue: true, key: `showMyProjects` });
  const [activeTab, setActiveTab] = useState(0);
  const [includeArchivedProjects, setIncludeArchivedProjects] = useState(false);
  const mainProjects = useAllProjects();
  // Archived projects are fetched separately (archived_only) and only after the user asks for them.
  const archived = useAllProjects({ archivedOnly: true, enabled: includeArchivedProjects });
  const { isLoadingInitial, isError } = mainProjects;
  const isLoadingMore = mainProjects.isLoadingMore || archived.isLoadingMore;
  const projects = useMemo(
    () =>
      mainProjects.projects && includeArchivedProjects
        ? [...mainProjects.projects, ...(archived.projects ?? [])]
        : mainProjects.projects,
    [mainProjects.projects, archived.projects, includeArchivedProjects]
  );
  const { getUser } = useOidcClient();
  const user = getUser();
  const userFullName = user ? (user.profile.name as string) : '';
  const [searchTerm, setSearchTerm] = useState('');
  const loadArchivedProjectsLabel = t(`${T_PATH}.btnLoadArchivedProjects`, {
    defaultValue: `${t(`${T_PATH}.searchbtnAriaLabel`)} ${t(`${T_PATH}.tabArchived`)}`,
  });

  usePageTitle(t('PAGES.homepage'));

  useBackgroundLoad(mainProjects);
  useBackgroundLoad(archived);

  const renderToolbar = () => {
    const hasDrupalLink = !!process.env[`REACT_APP_DRUPAL_BASE_URL`];
    const drupalBaseUrl = String(process.env[`REACT_APP_DRUPAL_BASE_URL`]);
    const drupalAdminLink = hasDrupalLink ? `${drupalBaseUrl}/admin/content` : '#';

    return (
      <Container className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.toolbarButtons}>
            <Button
              variant={showMyProjects ? ButtonVariant.Primary : ButtonVariant.Secondary}
              iconStart={<IconUser />}
              onClick={() => setShowMyProjects(true)}
            >
              {t(`${T_PATH}.btnMyProjects`)}
            </Button>
            <Button
              variant={showMyProjects ? ButtonVariant.Secondary : ButtonVariant.Primary}
              iconStart={<IconGroup />}
              onClick={() => setShowMyProjects(false)}
            >
              {t(`${T_PATH}.btnAllProjects`)}
            </Button>
          </div>
          <div className={styles.toolbarSearch}>
            <SearchInput
              label=""
              placeholder={t(`${T_PATH}.searchLabel`)}
              searchButtonAriaLabel={t(`${T_PATH}.searchbtnAriaLabel`)}
              clearButtonAriaLabel={t(`${T_PATH}.searchClearBtnLabel`)}
              onSubmit={() => null}
              onChange={(value) => setSearchTerm(value)}
            />
          </div>
        </div>
        <div className={styles.toolbarRight}>
          <a
            href={drupalAdminLink}
            className="hds-button hds-button--primary"
            target={hasDrupalLink ? '_blank' : ''}
            rel="noreferrer"
          >
            <span aria-hidden="true" className="hds-icon">
              <IconPlus />
            </span>
            <span className="hds-button__label">{t(`${T_PATH}.btnAddProject`)}</span>
          </a>
        </div>
      </Container>
    );
  };

  const renderProjects = () => {
    if (projects === undefined || !projects) {
      return (
        <Container>
          <p className={styles.statusText}>{t(`${T_PATH}.noProjects`)}</p>
        </Container>
      );
    }

    let visibleProjects = projects || [];

    if (showMyProjects) {
      visibleProjects = filterProjectsByEstateAgent(projects, userFullName);
    }

    const noProjects = (removeStyling?: boolean) => (
      <div className={cx(!removeStyling && styles.noProjectsText)}>
        <StatusText>{t(`${T_PATH}.noProjects`)}</StatusText>
      </div>
    );

    const renderProjectList = (filteredProjects: Project[]) => {
      if (!!filteredProjects.length) {
        return filteredProjects.map((project) => (
          <div key={project.uuid} className={styles.singleProject}>
            <ProjectCard project={project} renderAsLink />
          </div>
        ));
      }

      return noProjects();
    };

    if (!visibleProjects.length) {
      return (
        <Container>
          {showMyProjects ? <StatusText>{t(`${T_PATH}.noAssignedProjects`)}</StatusText> : noProjects(true)}
        </Container>
      );
    }

    if (searchTerm.length > 0) {
      const searchResults = visibleProjects.filter((project) =>
        project.housing_company.toLowerCase().includes(searchTerm.toLowerCase())
      );
      return (
        <>
          <Container>
            <h2 className={styles.searchText}>
              <span>{t(`${T_PATH}.searchResultsFor`)}:</span> <em>{`"${searchTerm}"`}</em>{' '}
              <span>&ndash;&nbsp; {t(`${T_PATH}.resultCount`, { count: searchResults.length })}</span>
            </h2>
          </Container>
          <Container wide>{renderProjectList(searchResults)}</Container>
        </>
      );
    }

    const archivedProjects = visibleProjects.filter((p) => p.archived);
    const upomingProjects = visibleProjects.filter(
      (p) => !p.archived && p.published && p.state_of_sale === StateOfSale.Upcoming
    );
    const publishedProjects = visibleProjects.filter(
      (p) => !p.archived && p.published && p.state_of_sale !== StateOfSale.Upcoming
    );
    const unpublishedProjects = visibleProjects.filter((p) => !p.archived && !p.published);

    const renderArchivedPanel = () => {
      if (!includeArchivedProjects) {
        return (
          <div className={styles.noProjectsText}>
            <Button
              onClick={() => {
                setActiveTab(3);
                setIncludeArchivedProjects(true);
              }}
            >
              {loadArchivedProjectsLabel}
            </Button>
          </div>
        );
      }
      if (archived.isError) {
        return (
          <Notification label={t(`${T_PATH}.errorTitle`)} type="error">
            {t(`${T_PATH}.errorLoadingProjects`)}
          </Notification>
        );
      }
      if (archived.projects === undefined) return <Spinner />;
      return renderProjectList(archivedProjects);
    };

    return (
      <Container wide>
        <Tabs initiallyActiveTab={activeTab}>
          <TabList className={styles.tabLinks} style={{ marginBottom: 'var(--spacing-m)' }}>
            <Tab onClick={() => setActiveTab(0)}>
              {t(`${T_PATH}.tabPublished`)} ({publishedProjects.length})
            </Tab>
            <Tab onClick={() => setActiveTab(1)}>
              {t(`${T_PATH}.tabUpcoming`)} ({upomingProjects.length})
            </Tab>
            <Tab onClick={() => setActiveTab(2)}>
              {t(`${T_PATH}.tabUnpublished`)} ({unpublishedProjects.length})
            </Tab>
            <Tab onClick={() => setActiveTab(3)}>
              {t(`${T_PATH}.tabArchived`)} ({archivedProjects.length})
            </Tab>
          </TabList>
          <TabPanel>{renderProjectList(publishedProjects)}</TabPanel>
          <TabPanel>{renderProjectList(upomingProjects)}</TabPanel>
          <TabPanel>{renderProjectList(unpublishedProjects)}</TabPanel>
          <TabPanel>{renderArchivedPanel()}</TabPanel>
        </Tabs>
      </Container>
    );
  };

  const renderContent = () => {
    if (isLoadingInitial) {
      return (
        <Container>
          <Spinner />
        </Container>
      );
    }

    if (!isLoadingInitial && isError) {
      return (
        <Container>
          <Notification label={t(`${T_PATH}.errorTitle`)} type="error">
            {t(`${T_PATH}.errorLoadingProjects`)}
          </Notification>
        </Container>
      );
    }

    if (!isLoadingInitial && !isError) {
      return (
        <>
          {renderProjects()}
          {isLoadingMore && (
            <Container>
              <Spinner />
            </Container>
          )}
        </>
      );
    }
  };

  return (
    <>
      <header className={styles.header}>
        <Container>
          <h1>{t(`${T_PATH}.pageTitle`)}</h1>
        </Container>
      </header>
      <Koros type="pulse" flipVertical style={{ fill: 'var(--color-engel)' }} />
      {renderToolbar()}
      {renderContent()}
    </>
  );
};

export default ProjectList;
