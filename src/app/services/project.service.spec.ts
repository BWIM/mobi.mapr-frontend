import { TestBed } from '@angular/core/testing';
import { testProviders } from '../testing/test-providers';
import { ProjectsService } from './project.service';
import { Project } from '../interfaces/project';

const project = (id: number) => ({ id, display_name: `P${id}` }) as unknown as Project;

describe('ProjectsService project context', () => {
  let service: ProjectsService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [testProviders()] });
    service = TestBed.inject(ProjectsService);
  });

  it('marks the first project of the session as initial', () => {
    expect(service.projectContext()).toBeNull();
    service.setProject(project(1));
    expect(service.projectContext()).toEqual({ id: 1, reason: 'initial' });
  });

  it('marks every later project as a switch, also with the project cleared in between', () => {
    service.setProject(project(1));
    service.clearProject();
    service.setProject(project(2));
    expect(service.projectContext()).toEqual({ id: 2, reason: 'switch' });

    service.setProject(project(3));
    expect(service.projectContext()).toEqual({ id: 3, reason: 'switch' });
  });

  it('keeps the context when the same project is set again', () => {
    service.setProject(project(1));
    const context = service.projectContext();
    service.setProject({ ...project(1), display_name: 'renamed' } as Project);
    expect(service.projectContext()).toBe(context);
  });
});
